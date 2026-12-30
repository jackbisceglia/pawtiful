import { Schema } from "effect";

import {
  hasMatchingDetailsTag,
  TaggedUnion,
} from "../../../lib/effect/index.js";
import { Id } from "../../../lib/id/service.js";
import { HalfHourUtcFromString } from "../../../lib/schema.js";
import { LocationId } from "../../locations/contract/schema.js";
import { ImplicitEventDetails } from "./variants/implicit.js";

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
  startsAt: HalfHourUtcFromString,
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
