import { SessionUserHeader } from "@pawtiful/core/modules/api/contract/middleware/session";
import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Effect, Option, Schema } from "effect";
import type { HttpServerRequest } from "effect/http";
import { HttpApiError } from "effect/http-api";

import type { Auth } from "../auth/auth.js";

const decodeUserId = Schema.decodeEffect(UserId);

type SessionContext = { readonly request: HttpServerRequest.HttpServerRequest };

const authenticatedSession = Effect.fn("Session.authenticated")(function* (
  auth: Auth["Service"],
  ctx: SessionContext,
) {
  const session = yield* auth.getSession(ctx.request.headers);
  if (!session) return Option.none();

  const userId = yield* decodeUserId(session.user.id);
  return Option.some({ ...session, userId });
});

export const requireAuthenticatedSession = Effect.fn(
  "Session.requireAuthenticated",
)(function* (auth: Auth["Service"], ctx: SessionContext) {
  const session = yield* authenticatedSession(auth, ctx).pipe(Effect.orDie);
  if (Option.isNone(session)) {
    return yield* new HttpApiError.Unauthorized({});
  }

  // The cookie is the sole credential; a client-supplied User ID may only fail closed on mismatch.
  const expectedUserId = ctx.request.headers[SessionUserHeader];
  if (expectedUserId !== undefined && expectedUserId !== session.value.userId) {
    return yield* new HttpApiError.Unauthorized({});
  }

  return session.value;
});

export const optionalAuthenticatedSession = Effect.fn(
  "Session.optionalAuthenticated",
)(function* (auth: Auth["Service"], ctx: SessionContext) {
  if (!ctx.request.headers.cookie) return Option.none();

  return yield* authenticatedSession(auth, ctx).pipe(
    Effect.tapErrorTag("SchemaError", () =>
      Effect.logWarning("Ignoring optional session with invalid User ID"),
    ),
    Effect.catchTag(
      ["AuthRequestError", "SchemaError"],
      () => Effect.succeedNone,
    ),
  );
});
