import { Schema } from "effect";
import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "effect/http-api";

import { EventTimeRange } from "../../events/contract/schema.js";
import { LocationNotFound } from "../../locations/contract/errors.js";
import {
  CreateLocationInput,
  Location,
  LocationId,
} from "../../locations/contract/schema.js";
import { EventWithVisits } from "../../visits/contract/schema.js";
import { SessionMiddleware } from "./middleware/session.js";

export const LocationsGroup = HttpApiGroup.make("locations")
  .add(
    HttpApiEndpoint.post("create", "/", {
      payload: CreateLocationInput,
      success: Location.pipe(HttpApiSchema.status(201)),
      error: HttpApiError.Forbidden,
    }).middleware(SessionMiddleware),
    HttpApiEndpoint.get("list", "/", { success: Schema.Array(Location) }),
    HttpApiEndpoint.get("get", "/:locationId", {
      params: { locationId: LocationId },
      success: Location,
      error: LocationNotFound.pipe(HttpApiSchema.status(404)),
    }),
    HttpApiEndpoint.get("listEvents", "/:locationId/events", {
      params: { locationId: LocationId },
      query: EventTimeRange,
      success: Schema.Array(EventWithVisits),
      error: LocationNotFound.pipe(HttpApiSchema.status(404)),
    }),
  )
  .prefix("/locations");
