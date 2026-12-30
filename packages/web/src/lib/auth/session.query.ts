import { Effect, Schema } from "effect";
import { Query } from "effect/ui";

import { RequestError } from "./errors.js";
import { User } from "./schema.js";
import { Auth } from "./service.js";

export const ViewerData = Query.Tag("auth/ViewerData");

export type SessionResult = Query.Result<typeof Session>;

export const sessionChangeKey = "pawtiful.session-change";
export class Session extends Query.Service<Session>()("auth/Session", {
  success: Schema.Option(User),
  error: RequestError,
  staleTime: "Infinity",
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
