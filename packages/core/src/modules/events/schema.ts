import { Schema } from "effect";

import { Id } from "../../lib/id/service.js";
import { ImplicitEventDetails } from "./implicit/schema.js";

export const EventId = Id.SchemaBranded("EventId");
export type EventId = typeof EventId.Type;

export const EventDetails = Schema.Union([ImplicitEventDetails]);
export type EventDetails = typeof EventDetails.Type;
