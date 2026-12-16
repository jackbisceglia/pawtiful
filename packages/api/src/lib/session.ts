import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Effect, Schema } from "effect";
import type { HttpServerRequest } from "effect/http";
import { HttpApiError } from "effect/http-api";

import type { Auth } from "../auth/auth.js";

const decodeUserId = Schema.decodeUnknownEffect(UserId);

export const requireAuthenticatedSession = Effect.fn(
  "Session.requireAuthenticated",
)(function* (
  auth: Auth["Service"],
  ctx: { readonly request: HttpServerRequest.HttpServerRequest },
) {
  const session = yield* auth
    .getSession(ctx.request.headers)
    .pipe(Effect.orDie);
  if (!session) {
    return yield* new HttpApiError.Unauthorized({});
  }

  const userId = yield* decodeUserId(session.user.id).pipe(Effect.orDie);

  return { ...session, userId };
});
