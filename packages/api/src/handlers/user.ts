import { Api } from "@pawtiful/core/modules/api/contract";
import { Users } from "@pawtiful/core/modules/users/contract/service";
import { Effect } from "effect";
import { HttpApiBuilder, HttpApiError } from "effect/http-api";

import { Auth } from "../auth/auth.js";
import { dieOnInfrastructureError } from "../lib/errors.js";
import { requireAuthenticatedSession } from "../lib/session.js";

export const UserGroupLayer = HttpApiBuilder.group(
  Api,
  "user",
  Effect.fn("UserHttpApi.group")(function* (handlers) {
    const auth = yield* Auth;
    const users = yield* Users;

    return handlers
      .handle(
        "get",
        Effect.fn("UserHttpApi.get")(
          function* (ctx) {
            const session = yield* requireAuthenticatedSession(auth, ctx);

            return yield* users.get(session.userId);
          },
          Effect.catchTag("UserNotFound", () =>
            Effect.fail(new HttpApiError.Unauthorized({})),
          ),
          dieOnInfrastructureError,
        ),
      )
      .handle(
        "update",
        Effect.fn("UserHttpApi.update")(
          function* (ctx) {
            const session = yield* requireAuthenticatedSession(auth, ctx);

            return yield* users.update(session.userId, ctx.payload);
          },
          Effect.catchTag("UserNotFound", () =>
            Effect.fail(new HttpApiError.Unauthorized({})),
          ),
          dieOnInfrastructureError,
        ),
      )
      .handle(
        "remove",
        Effect.fn("UserHttpApi.remove")(
          function* (ctx) {
            const session = yield* requireAuthenticatedSession(auth, ctx);

            return yield* users.remove(session.userId);
          },
          Effect.catchTag("UserNotFound", () =>
            Effect.fail(new HttpApiError.Unauthorized({})),
          ),
          dieOnInfrastructureError,
        ),
      );
  }),
);
