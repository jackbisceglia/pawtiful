import { Effect, Layer, Match, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AuthDialog, AuthRoute } from "./features/auth/dialog.component.js";
import { SessionError, SessionSplash } from "./features/auth/session-status.component.js";
import { SavedLocationUpdates, SavedLocationUpdatesLayer } from "./features/locations/saved-updates.component.js";
import { RequestError } from "./lib/auth/errors.js";
import type { User } from "./lib/auth/schema.js";
import { Auth } from "./lib/auth/service.js";
import { confirmedSession, Session, sessionChanges, ViewerData } from "./lib/auth/session.query.js";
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

type Model = typeof Model.Type;
const Model = Schema.Struct({
  route: Routes,
  // The page the sign-in dialog was opened from. A direct link to the dialog has none.
  opener: Schema.Option(Routes),
  signOut: AsyncResult.Schema({ error: RequestError }),
});

const Message = UiSchema.TaggedEnum({
  RouteChanged: { route: Routes },
  UserSignedIn: {},
  UserSignedOut: {},
  SessionChanged: {},
  RetryClicked: {},
  DialogClosed: {},
  SignOutClicked: {},
  SignOutFailed: { error: RequestError },
});

const visit = ({ opener, signOut }: Model, route: Routes): Model =>
  Schema.is(AuthRoute)(route)
    ? { route, opener, signOut: AsyncResult.initial() }
    : {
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

class RecheckSession extends Command.Service<RecheckSession>()("auth/RecheckSession", {
  success: Schema.Void,
  mode: "switch",
  invalidates: () => [ViewerData],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const context = yield* Effect.context<Session>();
      return Effect.fn("RecheckSession")(function* () {
        yield* Session.invalidate();
        yield* Session.get({}).pipe(Effect.provide(context), Effect.ignore);
      });
    }),
  );
}

const recheckSession = RecheckSession.make().pipe(Command.asNoop);

const Shell = Html.component({
  name: "PawtifulApp",
  props: Schema.Struct({ route: Routes }),
  model: Model,
  message: Message,
  restore: (model) => ({ ...model, signOut: AsyncResult.initial() }),
  queries: {
    session: {
      query: Session,
      args: () => ({}),
      // Keeps the User's name and email out of the browser's history.
      restore: false,
      onChange: (result) =>
        AsyncResult.isSuccess(result) && !result.waiting
          ? Option.match(result.value, {
              onNone: () => Message.UserSignedOut(),
              onSome: () => Message.UserSignedIn(),
            })
          : undefined,
    },
  },
}).make({
  init: ($) => visit({ route: $.props.route, opener: Option.none(), signOut: AsyncResult.initial() }, $.props.route),
  update: {
    RouteChanged: ($, { route }) => {
      const show = () => $.set(visit($.model, route)).run(checkSession);
      const redirect = (to: Routes) => $.set(visit($.model, to)).run(replace(to), checkSession);

      return AsyncResult.builder(confirmedSession($.queries.session))
        .onSuccess(
          Option.match({
            onNone: () => (Schema.is(PrivateRoute)(route) ? redirect(Routes.Home()) : show()),
            onSome: () => (Schema.is(EntryRoute)(route) ? redirect(Routes.Dashboard()) : show()),
          }),
        )
        .orElse(show);
    },
    UserSignedIn: ($) => {
      if (!Schema.is(EntryRoute)($.model.route)) return $.model;

      return Option.match(Option.filter($.model.opener, Schema.is(AppRoute)), {
        onNone: () => $.set(visit($.model, Routes.Dashboard())).run(replace(Routes.Dashboard())),
        onSome: (opener) => $.set(visit($.model, opener)).run(back),
      });
    },
    UserSignedOut: ($) => {
      const model = { ...$.model, signOut: AsyncResult.initial() };

      return Schema.is(PrivateRoute)(model.route)
        ? $.set(visit(model, Routes.Home())).run(replace(Routes.Home()))
        : model;
    },
    SessionChanged: ($) => $.run(recheckSession),
    RetryClicked: ($) => $.run(checkSession),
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
    prefetchLocation,
    sessionChanges(Message.SessionChanged()),
  ],
  view: (h, { route, opener, signOut }) => {
    const { session } = h.queries;
    const result = confirmedSession(session);
    const checkingSession = AsyncResult.isInitial(session);
    const appPage = (route: typeof AppRoute.Type, session: Option.Option<User>) =>
      SavedLocationUpdates(h, {
        props: { session, route, checkingSession },
        view: ({ notice }) =>
          Layout(h, {
            route,
            session: result,
            signOut,
            onSignOut: Message.SignOutClicked(),
            onRetry: Message.RetryClicked(),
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

    const page = Match.value(Option.getOrElse(opener, () => route)).pipe(
      Match.when(Schema.is(PrivateRoute), (route) =>
        AsyncResult.builder(result)
          .onSuccess((session) => appPage(route, session))
          .onError((error, { waiting }) => SessionError(h, { error, retrying: waiting, onRetry: Message.RetryClicked() }))
          .orElse(() => SessionSplash(h)),
      ),
      Match.tag("Locations", "Location", (route) => appPage(route, Option.flatten(AsyncResult.value(result)))),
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

const SessionLayer = Layer.provideMerge(Layer.mergeAll(CheckSession.layer, RecheckSession.layer, SignOut.layer), Session.layer);

export const App = Shell.pipe(
  Component.provide(Layer.mergeAll(SessionLayer, SavedLocationUpdatesLayer, LocationPrefetchLayer)),
);
