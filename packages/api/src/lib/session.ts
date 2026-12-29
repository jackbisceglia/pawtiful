import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Effect, Schema } from "effect";
import {
  HttpEffect,
  HttpServerResponse,
  type HttpServerRequest,
} from "effect/http";
import { HttpApiError } from "effect/http-api";

import type { Auth } from "../auth/auth.js";

const decodeUserId = Schema.decodeEffect(UserId);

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

export const optionalViewerId = Effect.fn("Session.optionalViewerId")(
  function* (
    auth: Auth["Service"],
    request: HttpServerRequest.HttpServerRequest,
  ) {
    yield* HttpEffect.appendPreResponseHandler((_request, response) =>
      Effect.succeed(
        HttpServerResponse.setHeader(response, "cache-control", "no-store"),
      ),
    );

    if (!request.headers.cookie) return undefined;

    const session = yield* auth
      .getSession(request.headers)
      .pipe(Effect.catchTag("AuthRequestError", () => Effect.succeed(null)));

    return session ? yield* decodeUserId(session.user.id) : undefined;
  },
);
