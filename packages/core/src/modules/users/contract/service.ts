import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type { UserNotFound } from "./errors.js";
import type { UpdateUserInput, User, UserId } from "./schema.js";

export class Users extends Context.Service<
  Users,
  {
    readonly get: (
      userId: UserId,
    ) => Effect.Effect<User, UserNotFound | DatabaseError | Schema.SchemaError>;
    readonly update: (
      userId: UserId,
      input: UpdateUserInput,
    ) => Effect.Effect<User, UserNotFound | DatabaseError | Schema.SchemaError>;
    /** Permanently deletes the account, its Guests and all Visits, including past attendance. */
    readonly remove: (
      userId: UserId,
    ) => Effect.Effect<void, UserNotFound | DatabaseError | Schema.SchemaError>;
  }
>()("@pawtiful/core/Users") {}
