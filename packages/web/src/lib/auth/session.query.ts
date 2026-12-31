import { Effect, Result, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Query } from "effect/ui";

import { RequestError } from "./errors.js";
import { User } from "./schema.js";
import { Auth } from "./service.js";

export const ViewerData = Query.Tag("auth/ViewerData");

export type SessionResult = Query.Result<typeof Session>;

/** Who is signed in. A failed recheck keeps the last answer, so an outage doesn't sign anyone out. */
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
      const check = yield* Effect.result(auth.getSession());

      if (Result.isSuccess(check)) return check.success;

      const last = yield* Session.peek({});

      return yield* Effect.fromOption(AsyncResult.value(last), () => check.failure);
    }),
  );
}
