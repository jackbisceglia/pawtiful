import { Schema } from "effect";

import { GuestId, MAX_ACTIVE_GUESTS_PER_USER } from "./schema.js";

/** A missing Guest and a Guest belonging to another User produce the same error. */
export class GuestNotFound extends Schema.TaggedError<
  GuestNotFound,
  { readonly brand: unique symbol }
>()("GuestNotFound", { guestId: GuestId }) {}

export class GuestArchived extends Schema.TaggedError<
  GuestArchived,
  { readonly brand: unique symbol }
>()("GuestArchived", { guestId: GuestId }) {}

export class GuestLimitReached extends Schema.TaggedError<
  GuestLimitReached,
  { readonly brand: unique symbol }
>()("GuestLimitReached", {
  limit: Schema.Literal(MAX_ACTIVE_GUESTS_PER_USER),
}) {}
