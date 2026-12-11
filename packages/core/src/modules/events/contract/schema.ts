import { DateTime, Schema } from "effect";

import {
  hasMatchingDetailsTag,
  TaggedUnion,
} from "../../../lib/effect/index.js";
import { Id } from "../../../lib/id/service.js";
import { QuarterHourUtcFromString } from "../../../lib/schema.js";
import { LocationId } from "../../locations/contract/schema.js";
import { ImplicitEventDetails } from "./variants/implicit.js";

/** Widest `EventTimeRange` a schedule query may request. */
export const MAX_EVENT_WINDOW_DAYS = 31;

export type EventId = typeof EventId.Type;
export const EventId = Id.SchemaBranded("EventId");

export type EventDetails = typeof EventDetails.Type;
export const EventDetails = TaggedUnion([ImplicitEventDetails]);

export type EventTag = typeof EventTag.Type;
export const EventTag = Schema.Literals(EventDetails.tags);

const eventFields = {
  id: EventId,
  _tag: EventTag,
  locationId: LocationId,
  startsAt: QuarterHourUtcFromString,
  details: EventDetails,
};

export type Event = typeof Event.Type;
export const Event = Schema.Struct({
  ...eventFields,
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
}).check(hasMatchingDetailsTag);

export type EventInsert = typeof EventInsert.Type;
export const EventInsert = Schema.Struct(eventFields).check(
  hasMatchingDetailsTag,
);

/** Half-open `[from, to)` window, at most `MAX_EVENT_WINDOW_DAYS` long. */
export type EventTimeRange = typeof EventTimeRange.Type;
export const EventTimeRange = Schema.Struct({
  from: Schema.DateTimeUtcFromString,
  to: Schema.DateTimeUtcFromString,
}).check(
  Schema.makeFilter(
    ({ from, to }: { from: DateTime.Utc; to: DateTime.Utc }) => {
      const diffMs = DateTime.toEpochMillis(to) - DateTime.toEpochMillis(from);
      if (diffMs <= 0) return "`from` must be earlier than `to`";
      if (diffMs > MAX_EVENT_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
        return `Time range cannot exceed ${String(MAX_EVENT_WINDOW_DAYS)} days`;
      }
      return true;
    },
  ),
);
