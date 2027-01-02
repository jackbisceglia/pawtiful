import type { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Context, Effect, Layer, Option, PubSub, Queue, Schema, Stream } from "effect";
import { Query } from "effect/ui";

import { RequestError } from "./errors.js";
import { User } from "./schema.js";
import { Auth } from "./service.js";

export const ViewerData = Query.Tag("auth/ViewerData");

export type SessionResult = Query.Result<typeof Session>;

export type SessionGuardEvent = { readonly _tag: "Unauthorized"; readonly generation: number };

/** Connects the session-scoped API client to App's session lifecycle without touching Query.Cache. */
export class SessionGuard extends Context.Service<
  SessionGuard,
  {
    readonly events: Stream.Stream<SessionGuardEvent>;
    readonly latch: (generation: number, userId: UserId) => void;
    readonly expectedUserId: (generation: number) => Option.Option<UserId>;
    readonly reportUnauthorized: (generation: number) => void;
    readonly recordSessionCheck: () => void;
    readonly sessionCheckCount: () => number;
  }
>()("@pawtiful/web/SessionGuard") {
  static readonly layer = Layer.effect(
    SessionGuard,
    Effect.gen(function* () {
      const pubsub = yield* PubSub.unbounded<SessionGuardEvent>();
      const bound = new Map<number, UserId>();
      let checks = 0;

      return SessionGuard.of({
        events: Stream.fromPubSub(pubsub),
        latch: (generation, userId) => {
          if (!bound.has(generation)) bound.set(generation, userId);
        },
        expectedUserId: (generation) => Option.fromUndefinedOr(bound.get(generation)),
        reportUnauthorized: (generation) => {
          PubSub.publishUnsafe(pubsub, { _tag: "Unauthorized" as const, generation });
        },
        recordSessionCheck: () => {
          checks += 1;
        },
        sessionCheckCount: () => checks,
      });
    }),
  );
}

/** Emits the Session check count captured on hide each time the host returns to visible. */
export const visibilityReturned: Stream.Stream<number, never, SessionGuard> = Stream.unwrap(
  Effect.gen(function* () {
    const signal = yield* Query.Visibility;
    const guard = yield* SessionGuard;

    return Stream.callback<number>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          let visible = signal.get();
          let checksWhenHidden = guard.sessionCheckCount();

          return signal.subscribe((next) => {
            const was = visible;
            visible = next;
            if (was && !next) {
              checksWhenHidden = guard.sessionCheckCount();
            } else if (!was && next) {
              Queue.offerUnsafe(queue, checksWhenHidden);
            }
          });
        }),
        (unsubscribe) => Effect.sync(unsubscribe),
      ),
    );
  }),
);

/** Who is signed in according to the server. */
export class Session extends Query.Service<Session>()("auth/Session", {
  success: Schema.Option(User),
  error: RequestError,
  staleTime: "1 minute",
  // Pages are rendered without the visitor's cookies.
  server: false,
}) {
  static readonly layer = this.toLayer(
    Effect.fn("Session.check")(function* () {
      const auth = yield* Auth;
      const guard = yield* Effect.serviceOption(SessionGuard);

      if (Option.isSome(guard)) guard.value.recordSessionCheck();

      const user = yield* auth.getSession();
      if (Option.isSome(guard) && Option.isSome(user)) {
        guard.value.latch(0, user.value.id);
      }

      return user;
    }),
  );
}
