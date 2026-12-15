import { Api } from "@pawtiful/core/modules/api/contract/api";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { infrastructureDefects } from "./infrastructure.js";

export const LocationsGroupLayer = HttpApiBuilder.group(
  Api,
  "locations",
  Effect.fn(function* (handlers) {
    const locations = yield* Locations;

    return handlers
      .handle(
        "list",
        Effect.fn("LocationsHttpApi.list")(function* () {
          return yield* locations
            .list()
            .pipe(Effect.catchTags(infrastructureDefects));
        }),
      )
      .handle(
        "get",
        Effect.fn("LocationsHttpApi.get")(function* ({ params }) {
          return yield* locations
            .get(params.locationId)
            .pipe(Effect.catchTags(infrastructureDefects));
        }),
      )
      .handle(
        "listEvents",
        Effect.fn("LocationsHttpApi.listEvents")(function* ({ params, query }) {
          const location = yield* locations
            .getWithSchedule(params.locationId, query)
            .pipe(Effect.catchTags(infrastructureDefects));
          return location.schedule;
        }),
      );
  }),
);
