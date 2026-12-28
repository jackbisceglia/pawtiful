import { Api } from "@pawtiful/core/modules/api/contract";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { Effect } from "effect";
import { HttpApiBuilder } from "effect/http-api";

import { dieOnInfrastructureError } from "../lib/errors.js";

export const LocationsGroupLayer = HttpApiBuilder.group(
  Api,
  "locations",
  Effect.fn("LocationsHttpApi.group")(function* (handlers) {
    const locations = yield* Locations;

    return handlers
      .handle(
        "list",
        Effect.fn("LocationsHttpApi.list")(function* () {
          return yield* locations.list();
        }, dieOnInfrastructureError),
      )
      .handle(
        "get",
        Effect.fn("LocationsHttpApi.get")(function* (ctx) {
          return yield* locations.get(ctx.params.locationId);
        }, dieOnInfrastructureError),
      )
      .handle(
        "listEvents",
        Effect.fn("LocationsHttpApi.listEvents")(function* (ctx) {
          const location = yield* locations.getWithSchedule(
            ctx.params.locationId,
            ctx.query,
          );

          return location.schedule;
        }, dieOnInfrastructureError),
      );
  }),
);
