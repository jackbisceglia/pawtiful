import { Context, type Effect, type Option, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { EventTimeRange } from "../../events/contract/schema.js";
import type { UserId } from "../../users/contract/schema.js";
import type { LocationNotFound } from "./errors.js";
import type { LocationWithSchedule } from "./schedule.js";
import type {
  Location,
  LocationId,
  LocationInsert,
  LocationWithViewer,
} from "./schema.js";

export class Locations extends Context.Service<
  Locations,
  {
    readonly get: (
      locationId: LocationId,
      viewerId: Option.Option<UserId>,
    ) => Effect.Effect<
      LocationWithViewer,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    /** Returns the Location and its public schedule, ordered by Event start time in `[from, to)`. */
    readonly getWithSchedule: (
      locationId: LocationId,
      range: EventTimeRange,
    ) => Effect.Effect<
      LocationWithSchedule,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    readonly list: (
      viewerId: Option.Option<UserId>,
    ) => Effect.Effect<
      readonly LocationWithViewer[],
      DatabaseError | Schema.SchemaError
    >;
    readonly listSaved: (
      userId: UserId,
    ) => Effect.Effect<readonly Location[], DatabaseError | Schema.SchemaError>;
    readonly save: (
      userId: UserId,
      locationId: LocationId,
    ) => Effect.Effect<void, LocationNotFound | DatabaseError>;
    readonly unsave: (
      userId: UserId,
      locationId: LocationId,
    ) => Effect.Effect<void, DatabaseError>;
    readonly upsert: (
      input: LocationInsert,
    ) => Effect.Effect<Location, DatabaseError | Schema.SchemaError>;
  }
>()("@pawtiful/core/Locations") {}
