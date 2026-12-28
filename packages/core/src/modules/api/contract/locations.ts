import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";

import { EventTimeRange } from "../../events/contract/schema.js";
import { LocationNotFound } from "../../locations/contract/errors.js";
import { Location, LocationId } from "../../locations/contract/schema.js";
import { EventWithVisits } from "../../visits/contract/schema.js";
import { SessionMiddleware } from "./middleware/session.js";

export const LocationsGroup = HttpApiGroup.make("locations")
  .add(
    HttpApiEndpoint.get("list", "/", { success: Schema.Array(Location) }),
    HttpApiEndpoint.get("listSaved", "/saved", {
      success: Schema.Array(Location),
    }).middleware(SessionMiddleware),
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
    HttpApiEndpoint.put("save", "/:locationId/saved", {
      params: { locationId: LocationId },
      success: HttpApiSchema.NoContent,
      error: LocationNotFound.pipe(HttpApiSchema.status(404)),
    }).middleware(SessionMiddleware),
    HttpApiEndpoint.delete("unsave", "/:locationId/saved", {
      params: { locationId: LocationId },
      success: HttpApiSchema.NoContent,
    }).middleware(SessionMiddleware),
  )
  .prefix("/locations");
