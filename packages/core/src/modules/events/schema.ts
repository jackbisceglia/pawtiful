import { Schema } from "effect";

import { Id } from "../../lib/id/service.js";

export const EventId = Id.SchemaBranded("EventId");
export type EventId = typeof EventId.Type;

/**
 * Discriminated union payload for Event details (ADR 0002).
 * MVP starts with server-managed implicit events; explicit hosted events
 * will be added as a separate tagged variant without nullable base columns.
 */
export const ImplicitEventDetails = Schema.TaggedStruct("implicit", {});
export type ImplicitEventDetails = typeof ImplicitEventDetails.Type;

export const EventDetails = Schema.Union([ImplicitEventDetails]);
export type EventDetails = typeof EventDetails.Type;
