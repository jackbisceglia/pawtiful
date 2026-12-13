import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { UserId } from "../../users/contract/schema.js";
import type {
  GuestArchived,
  GuestLimitReached,
  GuestNotFound,
} from "./errors.js";
import type {
  CreateGuestInput,
  Guest,
  GuestId,
  UpdateGuestInput,
} from "./schema.js";

/** Another User's Guest returns GuestNotFound to keep ownership private. */
export class Guests extends Context.Service<
  Guests,
  {
    readonly listActive: (
      userId: UserId,
    ) => Effect.Effect<readonly Guest[], DatabaseError | Schema.SchemaError>;
    readonly listArchived: (
      userId: UserId,
    ) => Effect.Effect<readonly Guest[], DatabaseError | Schema.SchemaError>;
    readonly create: (
      userId: UserId,
      input: CreateGuestInput,
    ) => Effect.Effect<
      Guest,
      GuestLimitReached | DatabaseError | Schema.SchemaError
    >;
    readonly update: (
      userId: UserId,
      guestId: GuestId,
      input: UpdateGuestInput,
    ) => Effect.Effect<
      Guest,
      GuestNotFound | GuestArchived | DatabaseError | Schema.SchemaError
    >;
    /** Archiving cancels future Visits that lose their last Guest. */
    readonly archive: (
      userId: UserId,
      guestId: GuestId,
    ) => Effect.Effect<
      Guest,
      GuestNotFound | DatabaseError | Schema.SchemaError
    >;
  }
>()("@pawtiful/core/Guests") {}
