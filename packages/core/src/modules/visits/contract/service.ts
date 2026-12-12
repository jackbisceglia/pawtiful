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
} from "./schema.js";

/**
 * A User's Visits. Every method is scoped by `userId`; another User's Visit
 * is reported as `VisitNotFound`. Writes run in one transaction and allow the
 * current 15-minute slot (17:07 may still check in at 17:00); earlier slots
 * fail with `VisitAlreadyPassed`.
 */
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
    /** Visits whose Event starts in or after the current slot, soonest first. */
    readonly listUpcoming: (
      userId: UserId,
    ) => Effect.Effect<readonly Visit[], DatabaseError | Schema.SchemaError>;
    /** Schedules at `(locationId, startsAt)`, finding or creating the implicit Event. */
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
    /** "+1" on an existing Event (implicit or, later, explicit). */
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
    /** Replaces the Visit's Guests. */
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
    /** Moves the Visit to another slot and removes the old implicit Event if left empty. */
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
    /** Hard-deletes the Visit and removes its implicit Event if left empty. */
    readonly cancel: (
      userId: UserId,
      visitId: VisitId,
    ) => Effect.Effect<
      void,
      VisitNotFound | VisitAlreadyPassed | DatabaseError | Schema.SchemaError
    >;
    /**
     * Deletes the User's Visits whose Event starts after now and removes
     * implicit Events left empty. Visits to started Events are history and
     * stay. Used by `Users.archive`; joins the caller's transaction.
     */
    readonly cancelFuture: (
      userId: UserId,
    ) => Effect.Effect<void, DatabaseError>;
    /**
     * Removes the Guest from the User's Visits whose Event starts after now,
     * deletes those Visits left with no Guests, and removes implicit Events
     * left empty. Used by `Guests.archive`; joins the caller's transaction.
     */
    readonly removeGuestFromFuture: (
      userId: UserId,
      guestId: GuestId,
    ) => Effect.Effect<void, DatabaseError>;
  }
>()("@pawtiful/core/Visits") {}
