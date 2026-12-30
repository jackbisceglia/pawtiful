import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";

import { Day } from "../../../lib/schema.js";
import { LocationNotFound } from "../../locations/contract/errors.js";
import {
  Location,
  LocationId,
  LocationWithViewer,
} from "../../locations/contract/schema.js";
import { EventWithVisits } from "../../visits/contract/schema.js";
import { NoStoreMiddleware } from "./middleware/no-store.js";
import { SessionMiddleware } from "./middleware/session.js";

const expectedViewer = { expectedUserId: Schema.optionalKey(Schema.String) };

export const LocationsGroup = HttpApiGroup.make("locations")
  .add(
    HttpApiEndpoint.get("listSaved", "/saved", {
      query: expectedViewer,
      success: Schema.Array(Location),
    }),
    HttpApiEndpoint.put("save", "/:locationId/saved", {
      query: expectedViewer,
      params: { locationId: LocationId },
      success: HttpApiSchema.NoContent,
      error: LocationNotFound.pipe(HttpApiSchema.status(404)),
    }),
    HttpApiEndpoint.delete("unsave", "/:locationId/saved", {
      query: expectedViewer,
      params: { locationId: LocationId },
      success: HttpApiSchema.NoContent,
    }),
  )
  .middleware(SessionMiddleware)
  .add(
    HttpApiEndpoint.get("list", "/", {
      success: Schema.Array(LocationWithViewer),
    }).middleware(NoStoreMiddleware),
    HttpApiEndpoint.get("get", "/:locationId", {
      params: { locationId: LocationId },
      success: LocationWithViewer,
      error: LocationNotFound.pipe(HttpApiSchema.status(404)),
    }).middleware(NoStoreMiddleware),
    HttpApiEndpoint.get("listEvents", "/:locationId/events", {
      params: { locationId: LocationId },
      query: { day: Schema.optional(Day) },
      success: Schema.Array(EventWithVisits),
      error: LocationNotFound.pipe(HttpApiSchema.status(404)),
    }),
  )
  .prefix("/locations");
