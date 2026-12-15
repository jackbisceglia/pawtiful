import { Api } from "@pawtiful/core/modules/api/contract/api";
import { CurrentUser } from "@pawtiful/core/modules/api/contract/session";
import { Guests } from "@pawtiful/core/modules/guests/contract/service";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { infrastructureDefects } from "./infrastructure.js";

export const GuestsGroupLayer = HttpApiBuilder.group(
  Api,
  "guests",
  Effect.fn(function* (handlers) {
    const guests = yield* Guests;

    return handlers
      .handle(
        "list",
        Effect.fn("GuestsHttpApi.list")(function* ({ query }) {
          const { id } = yield* CurrentUser;
          return yield* (
            query.status === "archived"
              ? guests.listArchived(id)
              : guests.listActive(id)
          ).pipe(Effect.catchTags(infrastructureDefects));
        }),
      )
      .handle(
        "create",
        Effect.fn("GuestsHttpApi.create")(function* ({ payload }) {
          const { id } = yield* CurrentUser;
          return yield* guests
            .create(id, payload)
            .pipe(Effect.catchTags(infrastructureDefects));
        }),
      )
      .handle(
        "update",
        Effect.fn("GuestsHttpApi.update")(function* ({ params, payload }) {
          const { id } = yield* CurrentUser;
          return yield* guests
            .update(id, params.guestId, payload)
            .pipe(Effect.catchTags(infrastructureDefects));
        }),
      )
      .handle(
        "archive",
        Effect.fn("GuestsHttpApi.archive")(function* ({ params }) {
          const { id } = yield* CurrentUser;
          return yield* guests
            .archive(id, params.guestId)
            .pipe(Effect.catchTags(infrastructureDefects));
        }),
      );
  }),
);
