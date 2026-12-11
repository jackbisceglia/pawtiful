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

/**
 * A User's own Guests. Every method is scoped by `userId`; another User's
 * Guest is reported as `GuestNotFound` to avoid id enumeration.
 */
export class Guests extends Context.Service<
  Guests,
  {
    readonly listActive: (
      userId: UserId,
    ) => Effect.Effect<readonly Guest[], DatabaseError | Schema.SchemaError>;
    readonly listArchived: (
      userId: UserId,
    ) => Effect.Effect<readonly Guest[], DatabaseError | Schema.SchemaError>;
    /** Fails with `GuestLimitReached` at `MAX_ACTIVE_GUESTS_PER_USER` active Guests. */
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
    /**
     * Idempotent soft delete. In one transaction: sets `archivedAt`, removes the
     * Guest from future Visits, deletes future Visits left with no Guests, and
     * removes implicit Events left empty. Historical Visits are kept.
     */
    readonly archive: (
      userId: UserId,
      guestId: GuestId,
    ) => Effect.Effect<
      Guest,
      GuestNotFound | DatabaseError | Schema.SchemaError
    >;
  }
>()("@pawtiful/core/Guests") {}
