import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { QuarterHourUtc } from "../../../lib/schema.js";
import type { LocationNotFound } from "../../locations/contract/errors.js";
import type { LocationId } from "../../locations/contract/schema.js";
import type { EventWithVisits } from "../../visits/contract/schema.js";
import type { EventNotFound } from "./errors.js";
import type { Event, EventId, EventTimeRange } from "./schema.js";

/**
 * Event reads plus the implicit Event lifecycle. `ensureImplicit` and
 * `cleanupEmptyImplicit` join the caller's `Database.transaction` through the
 * Effect context, so Visits/Guests/Users keep all events SQL here.
 */
export class Events extends Context.Service<
  Events,
  {
    readonly get: (
      eventId: EventId,
    ) => Effect.Effect<
      Event,
      EventNotFound | DatabaseError | Schema.SchemaError
    >;
    /**
     * Public schedule for `[range.from, range.to)` ordered by `startsAt, id`,
     * with each Event's Visits, Users and Guests, in one SQL round trip.
     * A missing Location fails with `LocationNotFound`.
     */
    readonly listByLocation: (
      locationId: LocationId,
      range: EventTimeRange,
    ) => Effect.Effect<
      readonly EventWithVisits[],
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    /** Finds or creates the implicit Event at `(locationId, startsAt)` and locks it FOR SHARE. */
    readonly ensureImplicit: (
      locationId: LocationId,
      startsAt: QuarterHourUtc,
    ) => Effect.Effect<
      Event,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    /** Locks the given implicit Events FOR UPDATE and deletes those with no Visits. */
    readonly cleanupEmptyImplicit: (
      eventIds: readonly EventId[],
    ) => Effect.Effect<void, DatabaseError>;
  }
>()("@pawtiful/core/Events") {}
