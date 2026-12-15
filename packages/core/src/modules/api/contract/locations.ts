import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";

import { EventTimeRange } from "../../events/contract/schema.js";
import { LocationNotFound } from "../../locations/contract/errors.js";
import { Location, LocationId } from "../../locations/contract/schema.js";
import { EventWithVisits } from "../../visits/contract/schema.js";

export const LocationNotFoundResponse = LocationNotFound.pipe(
  HttpApiSchema.status(404),
);

const params = { locationId: LocationId };

/** Public Locations and their schedules, without private User data. */
export const LocationsGroup = HttpApiGroup.make("locations").add(
  HttpApiEndpoint.get("list", "/locations", {
    success: Schema.Array(Location),
  }),
  HttpApiEndpoint.get("get", "/locations/:locationId", {
    params,
    success: Location,
    error: LocationNotFoundResponse,
  }),
  HttpApiEndpoint.get("listEvents", "/locations/:locationId/events", {
    params,
    query: EventTimeRange,
    success: Schema.Array(EventWithVisits),
    error: LocationNotFoundResponse,
  }),
);
