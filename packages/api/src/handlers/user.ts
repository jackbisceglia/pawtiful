import { Api } from "@pawtiful/core/modules/api/contract/api";
import { CurrentUser } from "@pawtiful/core/modules/api/contract/session";
import { Users } from "@pawtiful/core/modules/users/contract/service";
import { Effect } from "effect";
import { HttpApiBuilder, HttpApiError } from "effect/http-api";

import { infrastructureDefects } from "./infrastructure.js";

const currentUserRecovery = {
  ...infrastructureDefects,
  // The session outlived its User, so the request is no longer signed in.
  UserNotFound: () => Effect.fail(new HttpApiError.Unauthorized()),
};

export const UserGroupLayer = HttpApiBuilder.group(
  Api,
  "user",
  Effect.fn(function* (handlers) {
    const users = yield* Users;

    return handlers
      .handle(
        "get",
        Effect.fn("UserHttpApi.get")(function* () {
          const { id } = yield* CurrentUser;
          return yield* users
            .get(id)
            .pipe(Effect.catchTags(currentUserRecovery));
        }),
      )
      .handle(
        "update",
        Effect.fn("UserHttpApi.update")(function* ({ payload }) {
          const { id } = yield* CurrentUser;
          return yield* users
            .update(id, payload)
            .pipe(Effect.catchTags(currentUserRecovery));
        }),
      )
      .handle(
        "remove",
        Effect.fn("UserHttpApi.remove")(function* () {
          const { id } = yield* CurrentUser;
          yield* users.remove(id).pipe(Effect.catchTags(currentUserRecovery));
        }),
      );
  }),
);
