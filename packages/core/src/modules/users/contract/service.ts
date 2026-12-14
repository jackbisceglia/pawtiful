import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { UserArchived, UserNotFound } from "./errors.js";
import type { UpdateUserInput, User, UserId } from "./schema.js";

/** Manages User profiles and archives accounts. */
export class Users extends Context.Service<
  Users,
  {
    readonly get: (
      userId: UserId,
    ) => Effect.Effect<User, UserNotFound | DatabaseError | Schema.SchemaError>;
    readonly update: (
      userId: UserId,
      input: UpdateUserInput,
    ) => Effect.Effect<
      User,
      UserNotFound | UserArchived | DatabaseError | Schema.SchemaError
    >;
    /** Archives the User, revokes sessions and cancels future Visits without deleting history. */
    readonly archive: (
      userId: UserId,
    ) => Effect.Effect<User, UserNotFound | DatabaseError | Schema.SchemaError>;
  }
>()("@pawtiful/core/Users") {}
