import { Schema } from "effect";

import { EventId } from "./schema.js";

export class EventNotFound extends Schema.TaggedError<
  EventNotFound,
  { readonly brand: unique symbol }
>()("EventNotFound", { eventId: EventId }) {}

/** The implicit Event disappeared before the lookup could lock it. */
export class ImplicitEventDisappeared extends Schema.TaggedError<
  ImplicitEventDisappeared,
  { readonly brand: unique symbol }
>()("ImplicitEventDisappeared", {}) {}
