import { sessionUserHeader } from "@pawtiful/core/modules/api/contract/middleware/session";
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
  const expected = ctx.request.headers[sessionUserHeader];
  if (Option.isNone(session) || (expected !== undefined && expected !== session.value.userId)) {
    return yield* new HttpApiError.Unauthorized({});
  }

  return session.value;
});

export const optionalAuthenticatedSession = Effect.fn(
  "Session.optionalAuthenticated",
)(function* (auth: Auth["Service"], ctx: SessionContext) {
  if (!ctx.request.headers.cookie) return Option.none();

  return yield* authenticatedSession(auth, ctx).pipe(
    Effect.catchTag("AuthRequestError", () => Effect.succeed(Option.none())),
  );
});
