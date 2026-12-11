import { Context, type Effect, type Schema } from "effect";

import type { DatabaseError } from "../../../lib/database/errors.js";
import type {
  UserAlreadyExists,
  UserArchived,
  UserNotFound,
} from "./errors.js";
import type {
  CreateUserInput,
  EmailAddress,
  UpdateUserInput,
  User,
  UserId,
} from "./schema.js";

export class Users extends Context.Service<
  Users,
  {
    /** Finds a User by id, archived or not. */
    readonly get: (
      userId: UserId,
    ) => Effect.Effect<User, UserNotFound | DatabaseError | Schema.SchemaError>;
    /** Finds a User by (lowercase) email, archived or not. */
    readonly getByEmail: (
      email: EmailAddress,
    ) => Effect.Effect<User, UserNotFound | DatabaseError | Schema.SchemaError>;
    /** Inserts a User with a generated id; a taken email fails with `UserAlreadyExists`. */
    readonly create: (
      input: CreateUserInput,
    ) => Effect.Effect<
      User,
      UserAlreadyExists | DatabaseError | Schema.SchemaError
    >;
    /** Updates profile fields; archived Users fail with `UserArchived`. */
    readonly update: (
      userId: UserId,
      input: UpdateUserInput,
    ) => Effect.Effect<
      User,
      UserNotFound | UserArchived | DatabaseError | Schema.SchemaError
    >;
    /**
     * Idempotent soft delete. In one transaction: sets `archivedAt`, deletes the
     * User's sessions and future Visits, and removes implicit Events left empty.
     * Historical Visits are kept.
     */
    readonly archive: (
      userId: UserId,
    ) => Effect.Effect<User, UserNotFound | DatabaseError | Schema.SchemaError>;
  }
>()("@pawtiful/core/Users") {}
