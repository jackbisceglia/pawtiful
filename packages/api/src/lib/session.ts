import {
  AuthenticatedSession,
  SessionMiddleware,
} from "@pawtiful/core/modules/api/contract/middleware/session";
import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { Effect, Layer, Schema } from "effect";
import { Cookies, HttpEffect, HttpServerResponse } from "effect/http";
import { HttpApiError } from "effect/http-api";

import { Auth } from "../auth/auth.js";

const decodeUserId = Schema.decodeUnknownEffect(UserId);

export const SessionMiddlewareLayer = Layer.effect(
  SessionMiddleware,
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = auth.session.pipe(
      Effect.provide(RuntimeContext.phantom),
      Effect.orDie,
    );

    return SessionMiddleware.of(
      Effect.fn("Session.authenticate")(function* (next) {
        yield* HttpEffect.appendPreResponseHandler((_request, response) =>
          Effect.succeed(
            HttpServerResponse.setHeader(response, "cache-control", "no-store"),
          ),
        );

        const { userId, cookies } = yield* session;
        if (!Cookies.isEmpty(cookies)) {
          yield* HttpEffect.appendPreResponseHandler((_request, response) =>
            Effect.succeed(HttpServerResponse.mergeCookies(response, cookies)),
          );
        }

        if (userId === undefined) {
          return yield* new HttpApiError.Unauthorized({});
        }

        const id = yield* decodeUserId(userId).pipe(Effect.orDie);
        return yield* Effect.provideService(next, AuthenticatedSession, {
          userId: id,
        });
      }),
    );
  }),
);
