import { Schema } from "effect";

import { QuarterHourUtcFromString } from "../../../lib/schema.js";
import { EventId } from "../../events/contract/schema.js";
import { GuestId } from "../../guests/contract/schema.js";
import { UserId } from "../../users/contract/schema.js";
import { VisitId } from "./schema.js";

export class VisitNotFound extends Schema.TaggedError<
  VisitNotFound,
  { readonly brand: unique symbol }
>()("VisitNotFound", { visitId: VisitId }) {}

export class VisitAlreadyExists extends Schema.TaggedError<
  VisitAlreadyExists,
  { readonly brand: unique symbol }
>()("VisitAlreadyExists", { eventId: EventId, userId: UserId }) {}

/** Guest ids that are missing, archived, or owned by another User. */
export class VisitGuestsInvalid extends Schema.TaggedError<
  VisitGuestsInvalid,
  { readonly brand: unique symbol }
>()("VisitGuestsInvalid", { guestIds: Schema.Array(GuestId) }) {}

/** The slot started before the current 15-minute slot. */
export class VisitAlreadyPassed extends Schema.TaggedError<
  VisitAlreadyPassed,
  { readonly brand: unique symbol }
>()("VisitAlreadyPassed", { startsAt: QuarterHourUtcFromString }) {}
