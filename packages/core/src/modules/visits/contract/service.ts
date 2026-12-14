import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { EventNotFound } from "../../events/contract/errors.js";
import type { GuestId } from "../../guests/contract/schema.js";
import type { LocationNotFound } from "../../locations/contract/errors.js";
import type { UserId } from "../../users/contract/schema.js";
import type {
  VisitAlreadyExists,
  VisitAlreadyPassed,
  VisitGuestsInvalid,
  VisitNotFound,
} from "./errors.js";
import type {
  JoinEventInput,
  RescheduleVisitInput,
  ScheduleVisitInput,
  Visit,
  VisitGuestIds,
  VisitId,
  VisitWithEvent,
} from "./schema.js";

/** Schedules and manages a User’s participation in Events with their Guests. */
export class Visits extends Context.Service<
  Visits,
  {
    readonly get: (
      userId: UserId,
      visitId: VisitId,
    ) => Effect.Effect<
      Visit,
      VisitNotFound | DatabaseError | Schema.SchemaError
    >;
    /** Lists Visits in start-time order, including the current 15-minute slot. */
    readonly listUpcoming: (
      userId: UserId,
    ) => Effect.Effect<
      readonly VisitWithEvent[],
      DatabaseError | Schema.SchemaError
    >;
    readonly schedule: (
      userId: UserId,
      input: ScheduleVisitInput,
    ) => Effect.Effect<
      Visit,
      | LocationNotFound
      | VisitAlreadyExists
      | VisitGuestsInvalid
      | VisitAlreadyPassed
      | DatabaseError
      | Schema.SchemaError
    >;
    readonly joinEvent: (
      userId: UserId,
      input: JoinEventInput,
    ) => Effect.Effect<
      Visit,
      | EventNotFound
      | VisitAlreadyExists
      | VisitGuestsInvalid
      | VisitAlreadyPassed
      | DatabaseError
      | Schema.SchemaError
    >;
    readonly updateGuests: (
      userId: UserId,
      visitId: VisitId,
      guestIds: VisitGuestIds,
    ) => Effect.Effect<
      Visit,
      | VisitNotFound
      | VisitGuestsInvalid
      | VisitAlreadyPassed
      | DatabaseError
      | Schema.SchemaError
    >;
    /** Moves the Visit to a new slot or Location and keeps its Guests. */
    readonly reschedule: (
      userId: UserId,
      visitId: VisitId,
      input: RescheduleVisitInput,
    ) => Effect.Effect<
      Visit,
      | VisitNotFound
      | LocationNotFound
      | VisitAlreadyExists
      | VisitAlreadyPassed
      | DatabaseError
      | Schema.SchemaError
    >;
    readonly cancel: (
      userId: UserId,
      visitId: VisitId,
    ) => Effect.Effect<
      void,
      VisitNotFound | VisitAlreadyPassed | DatabaseError | Schema.SchemaError
    >;
    /** Cancels the User’s future Visits, leaving the current slot intact. */
    readonly cancelFuture: (
      userId: UserId,
    ) => Effect.Effect<void, DatabaseError>;
    readonly removeGuestFromFuture: (
      userId: UserId,
      guestId: GuestId,
    ) => Effect.Effect<void, DatabaseError>;
  }
>()("@pawtiful/core/Visits") {}
