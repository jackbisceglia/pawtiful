import { Context, Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Query, Subscription } from "effect/ui";

import { RequestError } from "./errors.js";
import { User } from "./schema.js";
import { Auth } from "./service.js";

export const ViewerData = Query.Tag("auth/ViewerData");

export type SessionResult = Query.Result<typeof Session>;

export const sessionChangeKey = "pawtiful.session-change";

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
      return yield* auth.getSession();
    }),
  );
}

// A previous success belongs to an unconfirmed User during a recheck or after a failure.
export const confirmedSession = (session: SessionResult): SessionResult =>
  AsyncResult.match(session, {
    onInitial: (initial) => initial,
    onSuccess: (success) => success.waiting ? AsyncResult.initial(true) : success,
    onFailure: ({ cause, waiting }) => AsyncResult.failure(cause, { waiting }),
  });

export const sessionChanges = <M>(message: M) => Subscription.direct<undefined, M>(
  "auth/SessionChanges",
  undefined,
  undefined,
  (context, { emit }) => {
    const changed = () => {
      emit(message);
    };
    const unsubscribe = Context.get(context, Query.Visibility).subscribe((visible) => {
      if (visible) changed();
    });
    const storage = (event: StorageEvent) => {
      if (event.key === sessionChangeKey) changed();
    };
    if (typeof addEventListener === "function") addEventListener("storage", storage);
    return () => {
      unsubscribe();
      if (typeof removeEventListener === "function") removeEventListener("storage", storage);
    };
  },
);
