import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { EventTimeRange } from "../../events/contract/schema.js";
import type { LocationNotFound } from "./errors.js";
import type { LocationWithSchedule } from "./schedule.js";
import type {
  CreateLocationInput,
  Location,
  LocationId,
  LocationInsert,
} from "./schema.js";

export class Locations extends Context.Service<
  Locations,
  {
    readonly get: (
      locationId: LocationId,
    ) => Effect.Effect<
      Location,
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
    readonly list: () => Effect.Effect<
      readonly Location[],
      DatabaseError | Schema.SchemaError
    >;
    readonly create: (
      input: CreateLocationInput,
    ) => Effect.Effect<Location, DatabaseError | Schema.SchemaError>;
    readonly upsert: (
      input: LocationInsert,
    ) => Effect.Effect<Location, DatabaseError | Schema.SchemaError>;
  }
>()("@pawtiful/core/Locations") {}
