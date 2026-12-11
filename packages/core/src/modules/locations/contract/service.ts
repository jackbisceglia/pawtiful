import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { LocationNotFound } from "./errors.js";
import type { Location, LocationId, LocationInsert } from "./schema.js";

export class Locations extends Context.Service<
  Locations,
  {
    readonly get: (
      locationId: LocationId,
    ) => Effect.Effect<
      Location,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    /** Every Location ordered by title. */
    readonly list: Effect.Effect<
      readonly Location[],
      DatabaseError | Schema.SchemaError
    >;
    /** Inserts or overwrites by id; idempotent park seeding. */
    readonly upsert: (
      input: LocationInsert,
    ) => Effect.Effect<Location, DatabaseError | Schema.SchemaError>;
  }
>()("@pawtiful/core/Locations") {}
