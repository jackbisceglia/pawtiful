import { Schema } from "effect";

import { hasMatchingDetailsTag } from "../../../lib/effect/index.js";
import { Id } from "../../../lib/id/service.js";
import { QuarterHourUtcFromString } from "../../../lib/schema.js";
import { Event, EventId } from "../../events/contract/schema.js";
import { GuestId, PublicGuest } from "../../guests/contract/schema.js";
import { LocationId } from "../../locations/contract/schema.js";
import { PublicUser, UserId } from "../../users/contract/schema.js";

export const MAX_GUESTS_PER_VISIT = 10;

export type VisitId = typeof VisitId.Type;
export const VisitId = Id.SchemaBranded("VisitId");

/** 1–`MAX_GUESTS_PER_VISIT` unique Guest ids. */
export type VisitGuestIds = typeof VisitGuestIds.Type;
export const VisitGuestIds = Schema.Array(GuestId).check(
  Schema.isMinLength(1),
  Schema.isMaxLength(MAX_GUESTS_PER_VISIT),
  Schema.makeFilter(
    (ids: readonly string[]) =>
      new Set(ids).size === ids.length || "Guest IDs must be unique",
  ),
);

export type Visit = typeof Visit.Type;
export const Visit = Schema.Struct({
  id: VisitId,
  eventId: EventId,
  userId: UserId,
  guestIds: VisitGuestIds,
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

/** `Visits.schedule` input: the slot to find or create an implicit Event for. */
export type ScheduleVisitInput = typeof ScheduleVisitInput.Type;
export const ScheduleVisitInput = Schema.Struct({
  locationId: LocationId,
  startsAt: QuarterHourUtcFromString,
  guestIds: VisitGuestIds,
});

/** `Visits.joinEvent` input: "+1" on an existing Event. */
export type JoinEventInput = typeof JoinEventInput.Type;
export const JoinEventInput = Schema.Struct({
  eventId: EventId,
  guestIds: VisitGuestIds,
});

/** `Visits.reschedule` input: the slot to move the Visit to. */
export type RescheduleVisitInput = typeof RescheduleVisitInput.Type;
export const RescheduleVisitInput = Schema.Struct({
  locationId: LocationId,
  startsAt: QuarterHourUtcFromString,
});

/** Hydrated attendance entry nested inside `EventWithVisits` for public schedule views. */
export type VisitAttendee = typeof VisitAttendee.Type;
export const VisitAttendee = Schema.Struct({
  visitId: VisitId,
  user: PublicUser,
  guests: Schema.Array(PublicGuest),
  createdAt: Schema.DateTimeUtcFromString,
});

/** Hydrated schedule entry returned by `Events.listByLocation`. */
export type EventWithVisits = typeof EventWithVisits.Type;
export const EventWithVisits = Schema.Struct({
  ...Event.fields,
  visits: Schema.Array(VisitAttendee),
}).check(hasMatchingDetailsTag);
