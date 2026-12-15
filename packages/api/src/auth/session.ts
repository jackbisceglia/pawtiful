import {
  CurrentUser,
  Session,
} from "@pawtiful/core/modules/api/contract/session";
import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { Effect, Layer, Schema } from "effect";
import { HttpServerRequest } from "effect/http";
import { HttpApiError } from "effect/http-api";

import { Auth } from "./auth.js";

const decodeUserId = Schema.decodeUnknownEffect(UserId);

/** Resolves `CurrentUser` from the Better Auth session cookie on each request. */
export const SessionLayer = Layer.effect(
  Session,
  Effect.gen(function* () {
    const auth = yield* Auth;

    return Session.of(
      Effect.fn("Session")(function* (httpEffect) {
        const request = yield* HttpServerRequest.HttpServerRequest;
        const session = yield* auth
          .getSession(request.headers)
          .pipe(Effect.provide(RuntimeContext.phantom), Effect.orDie);

        if (session === null) {
          return yield* new HttpApiError.Unauthorized();
        }

        const id = yield* decodeUserId(session.user.id).pipe(Effect.orDie);
        return yield* Effect.provideService(httpEffect, CurrentUser, { id });
      }),
    );
  }),
);
