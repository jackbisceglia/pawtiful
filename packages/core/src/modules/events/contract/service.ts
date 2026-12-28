import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { HalfHourUtc } from "../../../lib/schema.js";
import type { LocationNotFound } from "../../locations/contract/errors.js";
import type { LocationId } from "../../locations/contract/schema.js";
import type { EventNotFound } from "./errors.js";
import type { Event, EventId } from "./schema.js";

export class Events extends Context.Service<
  Events,
  {
    readonly get: (
      eventId: EventId,
    ) => Effect.Effect<
      Event,
      EventNotFound | DatabaseError | Schema.SchemaError
    >;
    readonly getOrCreateImplicit: (
      locationId: LocationId,
      startsAt: HalfHourUtc,
    ) => Effect.Effect<
      Event,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    /** Resolves the destination inside the Visit's rescheduling transaction. */
    readonly getOrCreateMoveTarget: (
      from: EventId,
      to: Pick<Event, "locationId" | "startsAt">,
    ) => Effect.Effect<
      Event,
      LocationNotFound | DatabaseError | Schema.SchemaError
    >;
    readonly cleanupEmptyImplicit: (
      eventIds: readonly EventId[],
    ) => Effect.Effect<void, DatabaseError>;
  }
>()("@pawtiful/core/Events") {}
