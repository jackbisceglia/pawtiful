import { Effect, Equal, Layer, Match, Option, Schema, Stream } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Query, Router, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AuthDialog, AuthRoute } from "./features/auth/dialog.component.js";
import { SessionError, SessionSplash } from "./features/auth/session-status.component.js";
import { SavedLocationUpdates, SavedLocationUpdatesLayer } from "./features/locations/saved-updates.component.js";
import { scopedApiClientLayer } from "./lib/api/service.js";
import { RequestError } from "./lib/auth/errors.js";
import { User } from "./lib/auth/schema.js";
import { Auth, AuthChanges } from "./lib/auth/service.js";
import { Session, SessionGuard, type SessionResult, ViewerData, visibilityReturned } from "./lib/auth/session.query.js";
import { DashboardPage } from "./routes/(app)/@dashboard/page.js";
import { Layout } from "./routes/(app)/layout.js";
import { LocationPage } from "./routes/(app)/@parks/[id]/page.js";
import { LocationPrefetchLayer, prefetchLocation } from "./routes/(app)/@parks/[id]/prefetch.js";
import { LocationsPage } from "./routes/(app)/@parks/page.js";
import { ProfilePage } from "./routes/(app)/@profile/page.js";
import type { DevRoute } from "./routes/(dev)/page.js";
import { FlyerPage } from "./routes/(print)/@parks/[id]/@flyer/page.js";
import { LandingPage } from "./routes/(marketing)/landing/page.js";
import { AppRouteKeys, PublicRouteKeys, Routes } from "./routes/index.js";
import { NotFoundPage } from "./routes/not-found.js";
import { Feedback } from "./ui/Feedback.js";

const LazyDevPage = import.meta.env.DEV
  ? Option.some(Component.lazy("DevPage", () => import("./routes/(dev)/page.js").then((module) => module.DevPage)))
  : Option.none();

const DevPage = <M>(h: Html.H<M>, route: DevRoute) =>
  Option.match(LazyDevPage, {
    onNone: () => NotFoundPage(h, {}),
    onSome: (DevPage) => DevPage(h, { key: "dev", props: { route }, fallback: () => h.p.children("Loading…") }),
  });

const AppRoute = Routes.subset(AppRouteKeys);
const PublicRoute = Routes.subset(PublicRouteKeys);
const PrivateRoute = Routes.subset(["Dashboard", "Profile"]);
const EntryRoute = Routes.subset(["Home", "SignIn", "SignUp"]);

type AuthState = typeof AuthState.Type;
const AuthState = UiSchema.TaggedEnum({
  Pending: {},
  Confirmed: {
    user: Schema.Option(User),
    unauthorizedFor: Schema.Option(User.fields.id),
  },
  Unconfirmed: {
    previousUserId: Schema.Option(User.fields.id),
    fromUnauthorized: Schema.Boolean,
    failed: Schema.Option(RequestError),
  },
});

const confirmedUser = (auth: AuthState): Option.Option<Option.Option<User>> =>
  auth._tag === "Confirmed" ? Option.some(auth.user) : Option.none();

const currentUserId = (auth: AuthState): Option.Option<typeof User.fields.id.Type> =>
  Match.value(auth).pipe(
    Match.tag("Pending", () => Option.none()),
    Match.tag("Confirmed", ({ user }) => Option.map(user, ({ id }) => id)),
    Match.tag("Unconfirmed", ({ previousUserId }) => previousUserId),
    Match.exhaustive,
  );

const RecheckReason = Schema.Literals(["none", "visibility", "crossTab", "unauthorized"]);

type Model = typeof Model.Type;
const Model = Schema.Struct({
  route: Routes,
  // The page the sign-in dialog was opened from. A direct link to the dialog has none.
  opener: Schema.Option(Routes),
  signOut: AsyncResult.Schema({ error: RequestError }),
  auth: AuthState,
  generation: Schema.Finite,
  boundUserId: Schema.Option(User.fields.id),
  checkId: Schema.Finite,
  rechecking: RecheckReason,
});

const Message = UiSchema.TaggedEnum({
  RouteChanged: { route: Routes },
  SessionUpdated: { user: Schema.Option(User) },
  CrossTabChanged: {},
  VisibilityReturned: { checksWhenHidden: Schema.Finite },
  UnauthorizedObserved: { generation: Schema.Finite },
  RecheckSucceeded: { checkId: Schema.Finite, user: Schema.Option(User) },
  RecheckSkipped: { checkId: Schema.Finite },
  RecheckFailed: { checkId: Schema.Finite, error: RequestError },
  RetryClicked: {},
  DialogClosed: {},
  SignOutClicked: {},
  SignOutFailed: { error: RequestError },
});

const visit = ({ opener, signOut, ...rest }: Model, route: Routes): Model =>
  Schema.is(AuthRoute)(route)
    ? { ...rest, route, opener, signOut: AsyncResult.initial() }
    : {
        ...rest,
        route,
        opener: Option.some(route),
        // An error belongs to the page it happened on.
        signOut: signOut.waiting ? signOut : AsyncResult.initial(),
      };

const replace = (route: Routes) => Router.replace(Routes, route).pipe(Command.asNoop);
const back = Router.Back.make({}).pipe(Command.asNoop);

class SignOut extends Command.Service<SignOut>()("auth/SignOut", {
  success: Schema.Void,
  error: RequestError,
  invalidates: () => [Session, ViewerData],
  writes: () => [Session.set({}, Option.none())],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const auth = yield* Auth;

      return auth.signOut;
    }),
  );
}

const signOut = SignOut.make().pipe(
  Command.match({
    onSuccess: () => Component.noop,
    onFailure: (error) => Message.SignOutFailed({ error }),
  }),
);

/** Asks the server again only when the last answer is old or failed. */
class CheckSession extends Command.Service<CheckSession>()("auth/CheckSession", { success: Schema.Void }) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const context = yield* Effect.context<Session>();

      return () => Session.prefetch({}).pipe(Effect.provide(context));
    }),
  );
}

const checkSession = CheckSession.make().pipe(Command.asNoop);

/** Authoritative session recheck whose latest invocation wins. */
class RecheckSession extends Command.Service<RecheckSession>()("auth/RecheckSession", {
  args: { checkId: Schema.Finite, ifUncheckedSince: Schema.Option(Schema.Finite) },
  success: Schema.Option(Schema.Option(User)),
  error: RequestError,
  mode: "switch",
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const auth = yield* Auth;
      const guard = yield* SessionGuard;
      const context = yield* Effect.context<Session>();

      return Effect.fnUntraced(function* ({ ifUncheckedSince }) {
        if (Option.isSome(ifUncheckedSince)) {
          const current = yield* Session.peek({}).pipe(Effect.provide(context));
          if (current.waiting || guard.sessionCheckCount() !== ifUncheckedSince.value) {
            return Option.none();
          }
        }

        return Option.some(yield* auth.getSession());
      });
    }),
  );
}

const recheckSession = (checkId: number, ifUncheckedSince: Option.Option<number> = Option.none()) =>
  RecheckSession.make({ checkId, ifUncheckedSince }).pipe(
    Command.match({
      onSuccess: Option.match({
        onNone: () => Message.RecheckSkipped({ checkId }),
        onSome: (user) => Message.RecheckSucceeded({ checkId, user }),
      }),
      onFailure: (error) => Message.RecheckFailed({ checkId, error }),
    }),
  );

/** Latches the generation's expected User once, before any private request in that generation fires. */
class LatchSession extends Command.Service<LatchSession>()("auth/LatchSession", {
  args: { generation: Schema.Finite, userId: User.fields.id },
  success: Schema.Void,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const guard = yield* SessionGuard;

      return ({ generation, userId }) =>
        Effect.sync(() => {
          guard.latch(generation, userId);
        });
    }),
  );
}

const latchSession = (generation: number, user: Option.Option<User>) =>
  Option.map(user, ({ id }) => LatchSession.make({ generation, userId: id }).pipe(Command.asNoop));

/** Refreshes viewer-dependent public queries when an anonymous visitor signs in in place. */
class RefreshViewerData extends Command.Service<RefreshViewerData>()("auth/RefreshViewerData", {
  success: Schema.Void,
  invalidates: () => [ViewerData],
}) {
  static readonly layer = this.toLayer(() => Effect.void);
}

const ScopeEvents = UiSchema.TaggedEnum({
  SignOutRequested: {},
  RetryRequested: {},
});

const ScopeProps = Schema.Struct({
  generation: Schema.Finite,
  boundUserId: Schema.Option(User.fields.id),
  route: AppRoute,
  session: Schema.Option(User),
  navbarSession: AsyncResult.Schema({ success: Schema.Option(User), error: RequestError }),
  checkingInitial: Schema.Boolean,
  signOut: AsyncResult.Schema({ error: RequestError }),
});

const ScopeMessage = UiSchema.TaggedEnum({
  SignOutClicked: {},
  RetryClicked: {},
  ViewerSignedIn: {},
});

/** Owns the per-session query cache and authenticated API client for all app pages. */
const SessionScope = Component.provide(
  Html.component({
    name: "SessionScope",
    props: ScopeProps,
    model: Schema.Struct({}),
    message: ScopeMessage,
    events: ScopeEvents,
    restore: false,
  }).make({
    init: () => ({}),
    onPropsChange: (props, previous) =>
      !previous.checkingInitial && Option.isNone(previous.session) && Option.isSome(props.session)
        ? ScopeMessage.ViewerSignedIn()
        : undefined,
    update: {
      SignOutClicked: ($) => $.emit(ScopeEvents.SignOutRequested()),
      RetryClicked: ($) => $.emit(ScopeEvents.RetryRequested()),
      ViewerSignedIn: ($) => $.run(RefreshViewerData.make().pipe(Command.asNoop)),
    },
    subscriptions: () => [prefetchLocation],
    view: (h) => {
      const { route, session, navbarSession, checkingInitial, signOut } = h.props;

      return SavedLocationUpdates(h, {
        props: { session, route, checkingSession: checkingInitial },
        view: ({ notice }) =>
          Layout(h, {
            route,
            session: navbarSession,
            signOut,
            onSignOut: ScopeMessage.SignOutClicked(),
            onRetry: ScopeMessage.RetryClicked(),
          }).children(
            AppRoute.match(route, {
              Dashboard: () => DashboardPage(h, { props: { session } }),
              Profile: () => ProfilePage(h, { props: { session } }),
              Locations: () => LocationsPage(h, { props: { session } }),
              Location: ({ params: { id }, search: { day } }) =>
                LocationPage(h, { key: id, props: { id, day, session } }),
            }),
            Option.isSome(notice) && Feedback(h, notice.value),
          ),
      });
    },
  }),
  {
    key: ({ generation, boundUserId }) => ({ generation, boundUserId }),
    layer: ({ generation, boundUserId }) => {
      const apiClient = Layer.unwrap(
        Effect.gen(function* () {
          const guard = yield* SessionGuard;

          return scopedApiClientLayer({
            expectedUserId: () => Option.orElse(boundUserId, () => guard.expectedUserId(generation)),
            onUnauthorized: () => {
              guard.reportUnauthorized(generation);
            },
          });
        }),
      );

      return Layer.mergeAll(
        Query.layer(),
        RefreshViewerData.layer,
        Layer.provideMerge(Layer.mergeAll(SavedLocationUpdatesLayer, LocationPrefetchLayer), apiClient),
      );
    },
  },
);

const navbarSessionOf = (auth: AuthState, query: SessionResult, rechecking: boolean): SessionResult =>
  Match.value(auth).pipe(
    Match.tag("Pending", () => query),
    Match.tag("Confirmed", ({ user }) => AsyncResult.success(user)),
    Match.tag("Unconfirmed", ({ failed }) =>
      Option.match(failed, {
        onNone: () => AsyncResult.initial(true),
        onSome: (error) => AsyncResult.fail(error, { waiting: rechecking }),
      }),
    ),
    Match.exhaustive,
  );

const redirectFor = (model: Model, user: Option.Option<User>) =>
  Option.match(user, {
    onNone: () =>
      Schema.is(PrivateRoute)(model.route)
        ? { model: visit(model, Routes.Home()), commands: [replace(Routes.Home())] as const }
        : { model, commands: [] as const },
    onSome: () =>
      Schema.is(EntryRoute)(model.route)
        ? Option.match(Option.filter(model.opener, Schema.is(AppRoute)), {
            onNone: () => ({ model: visit(model, Routes.Dashboard()), commands: [replace(Routes.Dashboard())] as const }),
            onSome: (opener) => ({ model: visit(model, opener), commands: [back] as const }),
          })
        : { model, commands: [] as const },
  });

const initialAuth = {
  auth: AuthState.Pending(),
  generation: 0,
  boundUserId: Option.none<typeof User.fields.id.Type>(),
  checkId: 0,
  rechecking: "none" as const,
};

const transitionToConfirmed = (
  model: Model,
  user: Option.Option<User>,
  options: { readonly bumpGeneration: boolean; readonly unauthorizedFor?: Option.Option<typeof User.fields.id.Type>; readonly bumpCheckId?: boolean },
) => {
  const generation = options.bumpGeneration ? model.generation + 1 : model.generation;
  const boundUserId = options.bumpGeneration ? Option.map(user, ({ id }) => id) : model.boundUserId;
  const next: Model = {
    ...model,
    signOut: Option.isNone(user) ? AsyncResult.initial() : model.signOut,
    auth: AuthState.Confirmed({ user, unauthorizedFor: options.unauthorizedFor ?? Option.none() }),
    generation,
    boundUserId,
    checkId: options.bumpCheckId ? model.checkId + 1 : model.checkId,
    rechecking: "none",
  };
  const redirected = redirectFor(next, user);
  const latch = options.bumpGeneration ? Option.none() : latchSession(generation, user);

  return { model: redirected.model, commands: [...Option.toArray(latch), ...redirected.commands] };
};

const Shell = Html.component({
  name: "PawtifulApp",
  props: Schema.Struct({ route: Routes }),
  model: Model,
  message: Message,
  restore: (model) => ({ ...model, signOut: AsyncResult.initial(), ...initialAuth }),
  queries: {
    session: {
      query: Session,
      args: () => ({}),
      // Keeps the User's name and email out of the browser's history.
      restore: false,
      onChange: (result) =>
        AsyncResult.isSuccess(result) ? Message.SessionUpdated({ user: result.value }) : undefined,
    },
  },
}).make({
  init: ($) => visit({ route: $.props.route, opener: Option.none(), signOut: AsyncResult.initial(), ...initialAuth }, $.props.route),
  update: {
    RouteChanged: ($, { route }) => {
      const show = () => $.set(visit($.model, route)).run(checkSession);
      const redirect = (to: Routes) => $.set(visit($.model, to)).run(replace(to), checkSession);

      return Option.match(confirmedUser($.model.auth), {
        onNone: show,
        onSome: Option.match({
          onNone: () => (Schema.is(PrivateRoute)(route) ? redirect(Routes.Home()) : show()),
          onSome: () => (Schema.is(EntryRoute)(route) ? redirect(Routes.Dashboard()) : show()),
        }),
      });
    },
    SessionUpdated: ($, { user }) => {
      const { auth, rechecking } = $.model;
      if (auth._tag === "Unconfirmed" && rechecking !== "none") return $.model;

      if (auth._tag === "Confirmed" && Equal.equals(auth.user, user)) {
        return Option.isNone(user) && !AsyncResult.isInitial($.model.signOut)
          ? $.evolve({ signOut: () => AsyncResult.initial() })
          : $.model;
      }

      // Leaving a signed-in User starts a fresh generation; anonymous sign-in keeps the page mounted.
      const leavingUser = auth._tag === "Confirmed" && Option.isSome(auth.user);
      const bumpGeneration = leavingUser || (auth._tag === "Unconfirmed" && Option.isSome(user));
      const { model, commands } = transitionToConfirmed($.model, user, { bumpGeneration, bumpCheckId: true });

      return $.set(model).run(Command.interrupt(RecheckSession), ...commands);
    },
    CrossTabChanged: ($) => {
      const checkId = $.model.checkId + 1;

      return $.set({
        ...$.model,
        signOut: AsyncResult.initial(),
        auth: AuthState.Unconfirmed({
          previousUserId: currentUserId($.model.auth),
          fromUnauthorized: false,
          failed: Option.none(),
        }),
        generation: $.model.generation + 1,
        boundUserId: Option.none(),
        checkId,
        rechecking: "crossTab",
      }).run(recheckSession(checkId));
    },
    UnauthorizedObserved: ($, { generation }) => {
      if (
        generation !== $.model.generation ||
        $.model.rechecking === "unauthorized" ||
        $.model.auth._tag !== "Confirmed" ||
        Option.isNone($.model.auth.user)
      ) {
        return $.model;
      }

      const userId = $.model.auth.user.value.id;
      if (Option.contains($.model.auth.unauthorizedFor, userId)) return $.model;

      const checkId = $.model.checkId + 1;

      return $.set({ ...$.model, checkId, rechecking: "unauthorized" }).run(recheckSession(checkId));
    },
    VisibilityReturned: ($, { checksWhenHidden }) => {
      if ($.queries.session.waiting || $.model.rechecking !== "none" || $.model.auth._tag === "Pending") {
        return $.model;
      }

      const checkId = $.model.checkId + 1;
      const auth =
        $.model.auth._tag === "Unconfirmed"
          ? AuthState.Unconfirmed({ ...$.model.auth, failed: Option.none() })
          : $.model.auth;

      return $.set({ ...$.model, auth, checkId, rechecking: "visibility" }).run(
        recheckSession(checkId, Option.some(checksWhenHidden)),
      );
    },
    RecheckSkipped: ($, { checkId }) =>
      checkId === $.model.checkId ? $.evolve({ rechecking: () => "none" as const }) : $.model,
    RecheckSucceeded: ($, { checkId, user }) => {
      if (checkId !== $.model.checkId) return $.model;

      const { auth, rechecking } = $.model;
      if (auth._tag === "Confirmed" && Equal.equals(auth.user, user)) {
        const unauthorizedFor =
          rechecking === "unauthorized" && Option.isSome(user)
            ? Option.some(user.value.id)
            : rechecking === "visibility"
              ? Option.none()
              : auth.unauthorizedFor;

        return $.set({ ...$.model, auth: AuthState.Confirmed({ user, unauthorizedFor }), rechecking: "none" });
      }

      const sameUserAfter401 =
        auth._tag === "Unconfirmed" &&
        auth.fromUnauthorized &&
        Option.isSome(user) &&
        Option.contains(auth.previousUserId, user.value.id);
      const bumpGeneration =
        auth._tag === "Unconfirmed" ? Option.isSome(user) : auth._tag === "Confirmed" && Option.isSome(auth.user);
      const { model, commands } = transitionToConfirmed($.model, user, {
        bumpGeneration,
        unauthorizedFor: sameUserAfter401 ? Option.some(user.value.id) : Option.none(),
      });

      return $.set(model).run(...commands);
    },
    RecheckFailed: ($, { checkId, error }) => {
      if (checkId !== $.model.checkId) return $.model;

      if ($.model.auth._tag === "Unconfirmed") {
        return $.set({
          ...$.model,
          auth: AuthState.Unconfirmed({ ...$.model.auth, failed: Option.some(error) }),
          rechecking: "none",
        });
      }

      // A failed check after a 401 fails closed on private data while keeping public browsing usable.
      if ($.model.rechecking === "unauthorized") {
        return $.set({
          ...$.model,
          signOut: AsyncResult.initial(),
          auth: AuthState.Unconfirmed({
            previousUserId: currentUserId($.model.auth),
            fromUnauthorized: true,
            failed: Option.some(error),
          }),
          generation: $.model.generation + 1,
          boundUserId: Option.none(),
          rechecking: "none",
        });
      }

      return $.evolve({ rechecking: () => "none" as const });
    },
    RetryClicked: ($) => {
      if ($.model.auth._tag === "Unconfirmed") {
        const checkId = $.model.checkId + 1;

        return $.set({
          ...$.model,
          auth: AuthState.Unconfirmed({ ...$.model.auth, failed: Option.none() }),
          checkId,
          rechecking: $.model.auth.fromUnauthorized ? "unauthorized" : "crossTab",
        }).run(recheckSession(checkId));
      }

      return $.run(checkSession);
    },
    DialogClosed: ($) =>
      Option.match($.model.opener, {
        onNone: () => $.set(visit($.model, Routes.Home())).run(replace(Routes.Home())),
        onSome: (opener) => $.set(visit($.model, opener)).run(back),
      }),
    SignOutClicked: ($) =>
      $.model.signOut.waiting ? $.model : $.evolve({ signOut: () => AsyncResult.initial(true) }).run(signOut),
    SignOutFailed: ($, { error }) =>
      $.model.signOut.waiting ? $.evolve({ signOut: () => AsyncResult.fail(error) }) : $.model,
  },
  head: () => [Head.title("Pawtiful"), Head.titleTemplate((title) => `${title}, Pawtiful`)],
  subscriptions: ({ model }) => [
    Router.subscription(Routes, model.route, (route) => Message.RouteChanged({ route })),
    Subscription.make(
      "auth-changes",
      Stream.unwrap(
        Effect.gen(function* () {
          const changes = yield* AuthChanges;

          return changes.pipe(Stream.as(Message.CrossTabChanged()));
        }),
      ),
    ),
    Subscription.make(
      "session-guard",
      Stream.unwrap(
        Effect.gen(function* () {
          const guard = yield* SessionGuard;

          return guard.events.pipe(
            Stream.map((event) => Message.UnauthorizedObserved({ generation: event.generation })),
          );
        }),
      ),
    ),
    Subscription.make(
      "visibility",
      visibilityReturned.pipe(Stream.map((checksWhenHidden) => Message.VisibilityReturned({ checksWhenHidden }))),
    ),
  ],
  view: (h, { route, opener, signOut, auth, generation, boundUserId, rechecking }) => {
    const { session: result } = h.queries;
    const isRechecking = rechecking !== "none";
    const navbarSession = navbarSessionOf(auth, result, isRechecking);
    const checkingInitial = auth._tag === "Pending" && AsyncResult.isInitial(result);

    const appPage = (route: typeof AppRoute.Type, session: Option.Option<User>) =>
      SessionScope(h, {
        key: String(generation),
        props: { generation, boundUserId, route, session, navbarSession, checkingInitial, signOut },
        onEmit: {
          SignOutRequested: () => Message.SignOutClicked(),
          RetryRequested: () => Message.RetryClicked(),
        },
      });

    const page = Match.value(Option.getOrElse(opener, () => route)).pipe(
      Match.when(Schema.is(PrivateRoute), (route) =>
        Match.value(auth).pipe(
          Match.tag("Confirmed", ({ user }) => appPage(route, user)),
          Match.tag("Unconfirmed", ({ failed }) =>
            Option.match(failed, {
              onNone: () => SessionSplash(h),
              onSome: (error) => SessionError(h, { error, retrying: isRechecking, onRetry: Message.RetryClicked() }),
            }),
          ),
          Match.tag("Pending", () =>
            AsyncResult.builder(result)
              .onError((error, { waiting }) => SessionError(h, { error, retrying: waiting, onRetry: Message.RetryClicked() }))
              .orElse(() => SessionSplash(h)),
          ),
          Match.exhaustive,
        ),
      ),
      Match.tag("Locations", "Location", (route) =>
        appPage(route, auth._tag === "Confirmed" ? auth.user : Option.none()),
      ),
      Match.when(Schema.is(PublicRoute), (route) =>
        PublicRoute.match(route, {
          Flyer: ({ params }) => FlyerPage(h, { key: params.id, props: { id: params.id } }),
          Home: () => LandingPage(h, {}),
          SignIn: () => LandingPage(h, {}),
          SignUp: () => LandingPage(h, {}),
          NotFound: () => NotFoundPage(h, {}),
        }),
      ),
      Match.orElse((route) => DevPage(h, route)),
    );

    return h.div.children(
      page,
      Schema.is(AuthRoute)(route) && AuthDialog(h, { route, onClose: Message.DialogClosed() }),
    );
  },
});

const SessionLayer = Layer.provideMerge(
  Layer.mergeAll(CheckSession.layer, RecheckSession.layer, LatchSession.layer, SignOut.layer),
  Session.layer,
);

export const App = Shell.pipe(
  Component.provide(Layer.provideMerge(SessionLayer, SessionGuard.layer), { local: true }),
);
