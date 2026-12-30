import { Schema } from "effect";

import { hasMatchingDetailsTag } from "../../../lib/effect/index.js";
import { Id } from "../../../lib/id/service.js";
import { HalfHourUtcFromString } from "../../../lib/schema.js";
import { Event, EventId } from "../../events/contract/schema.js";
import { GuestId, PublicGuest } from "../../guests/contract/schema.js";
import { Location, LocationId } from "../../locations/contract/schema.js";
import { PublicUser, UserId } from "../../users/contract/schema.js";

export const MAX_GUESTS_PER_VISIT = 10;

export type VisitId = typeof VisitId.Type;
export const VisitId = Id.SchemaBranded("VisitId");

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

export type VisitWithEvent = typeof VisitWithEvent.Type;
export const VisitWithEvent = Schema.Struct({
  ...Visit.fields,
  guests: Schema.NonEmptyArray(PublicGuest),
  otherGuests: Schema.Array(PublicGuest),
  event: Schema.Struct({
    ...Event.fields,
    location: Location,
  }).check(hasMatchingDetailsTag),
});

export type ScheduleVisitInput = typeof ScheduleVisitInput.Type;
export const ScheduleVisitInput = Schema.Struct({
  locationId: LocationId,
  startsAt: HalfHourUtcFromString,
  guestIds: VisitGuestIds,
});

export type JoinEventInput = typeof JoinEventInput.Type;
export const JoinEventInput = Schema.Struct({
  eventId: EventId,
  guestIds: VisitGuestIds,
});

export type RescheduleVisitInput = typeof RescheduleVisitInput.Type;
export const RescheduleVisitInput = Schema.Struct({
  locationId: LocationId,
  startsAt: HalfHourUtcFromString,
});

export type VisitAttendee = typeof VisitAttendee.Type;
export const VisitAttendee = Schema.Struct({
  visitId: VisitId,
  user: PublicUser,
  guests: Schema.Array(PublicGuest),
  createdAt: Schema.DateTimeUtcFromString,
});

export type EventWithVisits = typeof EventWithVisits.Type;
export const EventWithVisits = Schema.Struct({
  ...Event.fields,
  visits: Schema.Array(VisitAttendee),
}).check(hasMatchingDetailsTag);
