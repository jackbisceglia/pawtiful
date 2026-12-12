import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { QuarterHourUtc } from "../../../lib/schema.js";
import type { LocationNotFound } from "../../locations/contract/errors.js";
import type { LocationId } from "../../locations/contract/schema.js";
import type { EventNotFound } from "./errors.js";
import type { Event, EventId } from "./schema.js";

export class Events extends Context.Service<
  Events,
  {
    /**
     * Reads one Event. Pass `lock: "share"` inside a transaction to keep the
     * Event from being deleted (for example by `cleanupEmptyImplicit`) until
     * the transaction ends.
     */
    readonly get: (
      eventId: EventId,
      options?: { readonly lock?: "share" },
    ) => Effect.Effect<
      Event,
      EventNotFound | DatabaseError | Schema.SchemaError
    >;
    readonly getOrCreateImplicit: (
      locationId: LocationId,
      startsAt: QuarterHourUtc,
    ) => Effect.Effect<
      Event,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    readonly cleanupEmptyImplicit: (
      eventIds: readonly EventId[],
    ) => Effect.Effect<void, DatabaseError>;
  }
>()("@pawtiful/core/Events") {}
