import { Api } from "@pawtiful/core/modules/api/contract";
import { AuthenticatedSession } from "@pawtiful/core/modules/api/contract/middleware/session";
import { Users } from "@pawtiful/core/modules/users/contract/service";
import { Effect } from "effect";
import { HttpApiBuilder, HttpApiError } from "effect/http-api";

import { dieOnInfrastructureError } from "../lib/errors.js";

export const UserGroupLayer = HttpApiBuilder.group(
  Api,
  "user",
  Effect.fn("UserHttpApi.group")(function* (handlers) {
    const users = yield* Users;

    return handlers
      .handle(
        "get",
        Effect.fn("UserHttpApi.get")(
          function* () {
            const session = yield* AuthenticatedSession;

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
            const session = yield* AuthenticatedSession;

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
          function* () {
            const session = yield* AuthenticatedSession;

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
