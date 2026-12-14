# Entity Spec: `User` & Better Auth

Implementation spec for `packages/core/src/modules/users/` and `packages/core/src/modules/auth/`. Read [patterns.md](./patterns.md) first for shared conventions.

---

## Locked-In Decisions

1. **ID format:** `UserId` and all Better Auth rows use UUIDv4 (`Id`).
2. **Authentication flow (Password signup + Password or Email OTP login):**
   - Explicit signup collects **Email + Display Name + Password** (`emailAndPassword: { enabled: true }` in Better Auth; hashed password stored in `auth_accounts.password`).
   - Returning users can sign in with **Password** or **Email OTP** (`emailOTP({ disableSignUp: true, storeOTP: "hashed" })`; hashed OTP stored in `auth_verifications`).
   - Because signup is explicit, `users.name` (`User.displayName`) is **`NOT NULL`**.
   - *(Note: update `docs/plan.md` §3 from "passwordless-only" to "explicit password signup + password or email OTP login".)*
3. **Better Auth column compatibility:** `usersTable` uses Better Auth's native `name` and `image` columns (zero custom field-mapping config), while `impl/row.ts` maps them cleanly to `User.displayName` and `User.photo`.
4. **Public read projection:** `PublicUser` (`{ id, displayName, photo }`) is declared immediately after `User` in `contract/schema.ts` for unauthenticated schedule views (omitting `email`, `emailVerified`, `archivedAt`, and timestamps).
5. **Photo format:** `User.photo` is optional (`PhotoUrl | null`), accepting either `https://...` or `data:image/(png|jpeg|jpg|webp|avif);base64,...` (defined in `packages/core/src/lib/schema.ts`).
6. **Soft delete:** `users.archivedAt` (`timestamptz`, nullable). `Users.archive(userId)` is idempotent and runs in a transaction: sets `archived_at = now`, deletes active `auth_sessions`, deletes future `visits` (`events.starts_at > now`), and cleans up any emptied implicit `events`. Historical visits remain intact. `users_email_idx` stays unique across all rows so Better Auth's `findUserByEmail` always resolves unambiguously.

---

## Contract Files (`contract/`)

### `packages/core/src/modules/users/contract/schema.ts`

```ts
import { Schema, Struct } from "effect";
import * as SchemaTransformation from "effect/SchemaTransformation";

import { Id } from "../../../lib/id/service.js";
import { fromTrimmedString, PhotoUrl } from "../../../lib/schema.js";

export type UserId = typeof UserId.Type;
export const UserId = Id.SchemaBranded("UserId");

export type EmailAddress = typeof EmailAddress.Type;
export const EmailAddress = Schema.String.check(
  Schema.isPattern(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, {
    identifier: "EmailAddress",
    description: "an email address",
  }),
).pipe(Schema.brand("EmailAddress"));

export const EmailAddressFromString = Schema.String.pipe(
  Schema.decode(
    SchemaTransformation.composeTransformation(
      SchemaTransformation.trim(),
      SchemaTransformation.toLowerCase(),
    ),
  ),
  Schema.decodeTo(EmailAddress),
);

export type DisplayName = typeof DisplayName.Type;
export const DisplayName = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(80),
).pipe(Schema.brand("DisplayName"));

export type User = typeof User.Type;
export const User = Schema.Struct({
  id: UserId,
  email: EmailAddress,
  emailVerified: Schema.Boolean,
  displayName: DisplayName,
  photo: Schema.NullOr(PhotoUrl),
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

/** Public read projection for unauthenticated schedule views (omits PII/auth fields). */
export type PublicUser = typeof PublicUser.Type;
export const PublicUser = User.mapFields(
  Struct.pick(["id", "displayName", "photo"]),
);

export type UserInsert = typeof UserInsert.Type;
export const UserInsert = Schema.Struct({
  id: UserId,
  email: EmailAddress,
  displayName: DisplayName,
  emailVerified: Schema.optional(Schema.Boolean),
  photo: Schema.optional(Schema.NullOr(PhotoUrl)),
});

export type UpdateUserInput = typeof UpdateUserInput.Type;
export const UpdateUserInput = Schema.Struct({
  displayName: Schema.optional(fromTrimmedString(DisplayName)),
  photo: Schema.optional(Schema.NullOr(PhotoUrl)),
});
```

### `packages/core/src/modules/users/contract/errors.ts`

```ts
import { Schema } from "effect";

import { EmailAddress, UserId } from "./schema.js";

export class UserAlreadyExists extends Schema.TaggedError<UserAlreadyExists>()(
  "UserAlreadyExists",
  { email: EmailAddress },
) {}

export class UserNotFound extends Schema.TaggedError<UserNotFound>()(
  "UserNotFound",
  {
    key: Schema.Literals(["id", "email"]),
    value: Schema.String,
  },
) {}

export class UserArchived extends Schema.TaggedError<UserArchived>()(
  "UserArchived",
  { userId: UserId },
) {}
```

### `packages/core/src/modules/users/contract/service.ts`

```ts
import { Context, type Effect, type Schema } from "effect";

import type {
  DatabaseReadError,
  DatabaseTransactionError,
  DatabaseWriteError,
} from "../../../lib/database/errors.js";
import type {
  UserAlreadyExists,
  UserArchived,
  UserNotFound,
} from "./errors.js";
import type {
  EmailAddress,
  UpdateUserInput,
  User,
  UserId,
  UserInsert,
} from "./schema.js";

export class Users extends Context.Service<
  Users,
  {
    readonly get: (
      userId: UserId,
    ) => Effect.Effect<
      User,
      UserNotFound | DatabaseReadError | Schema.SchemaError
    >;
    readonly getByEmail: (
      email: EmailAddress,
    ) => Effect.Effect<
      User,
      UserNotFound | DatabaseReadError | Schema.SchemaError
    >;
    readonly create: (
      input: Omit<UserInsert, "id">,
    ) => Effect.Effect<
      User,
      UserAlreadyExists | DatabaseWriteError | Schema.SchemaError
    >;
    readonly update: (
      userId: UserId,
      input: UpdateUserInput,
    ) => Effect.Effect<
      User,
      | UserNotFound
      | UserArchived
      | DatabaseReadError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
    readonly archive: (
      userId: UserId,
    ) => Effect.Effect<
      User,
      | UserNotFound
      | DatabaseTransactionError
      | DatabaseWriteError
      | Schema.SchemaError
    >;
  }
>()("@pawtiful/core/Users") {}
```

### `packages/core/src/modules/users/contract/sql.ts` (Pure DDL)

```ts
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import {
  postgresTable,
  timestamps,
} from "../../../lib/database/drizzle/index.js";

export const usersTable = postgresTable(
  "users",
  {
    id: text().primaryKey(),
    email: text().notNull(),
    emailVerified: boolean().default(false).notNull(),
    // Native Better Auth column names (`name`, `image`) mapped via impl/row.ts
    name: text().notNull(),
    image: text(),
    archivedAt: timestamp({ withTimezone: true, mode: "date" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("users_email_idx").on(table.email),
    check("users_email_lowercase_chk", sql`${table.email} = lower(${table.email})`),
  ],
);
```

### `packages/core/src/modules/auth/contract/sql.ts` (Contract-Only in `core`)

Better Auth runtime wiring lives in `packages/api/src/auth/auth.ts` (`drizzleAdapter` binding `user: usersTable`, `session: authSessionsTable`, `account: authAccountsTable`, `verification: authVerificationsTable`, with `emailAndPassword` + `emailOTP({ disableSignUp: true, storeOTP: "hashed" })`).

```ts
import { index, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import {
  postgresTable,
  timestamps,
} from "../../../lib/database/drizzle/index.js";
import { usersTable } from "../../users/contract/sql.js";

export const authSessionsTable = postgresTable(
  "auth_sessions",
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true, mode: "date" }).notNull(),
    token: text().notNull(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("auth_sessions_token_idx").on(table.token),
    index("auth_sessions_user_id_idx").on(table.userId),
  ],
);

export const authAccountsTable = postgresTable(
  "auth_accounts",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true, mode: "date" }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true, mode: "date" }),
    scope: text(),
    password: text(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("auth_accounts_provider_account_id_idx").on(
      table.providerId,
      table.accountId,
    ),
    index("auth_accounts_user_id_idx").on(table.userId),
  ],
);

export const authVerificationsTable = postgresTable(
  "auth_verifications",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true, mode: "date" }).notNull(),
    ...timestamps,
  },
  (table) => [index("auth_verifications_identifier_idx").on(table.identifier)],
);
```

---

## Implementation Notes (`impl/`)

- **`impl/row.ts`**: `fromRow(row: typeof usersTable.$inferSelect)` decodes via `Schema.decodeEffect(User)` mapping `name -> displayName` and `image -> photo`; `toInsert(input: UserInsert)` encodes via `Schema.encodeEffect(UserInsert)` using `exactOptional`.
- **`impl/layer.ts`**: Implements `UsersLayer` (`get`, `getByEmail`, `create` mapping `users_email_idx` unique violation to `UserAlreadyExists`, `update` rejecting archived users with `UserArchived`, and transactional idempotent `archive` revoking sessions, pruning future visits, and calling `Events.cleanupEmptyImplicit(eventIds)`).

---

## Drizzle Relations Contribution (`lib/database/definitions/relations.ts`)

```ts
usersTable: {
  authSessions: d.many.authSessionsTable({ from: d.usersTable.id, to: d.authSessionsTable.userId }),
  authAccounts: d.many.authAccountsTable({ from: d.usersTable.id, to: d.authAccountsTable.userId }),
  guests: d.many.guestsTable({ from: d.usersTable.id, to: d.guestsTable.userId }),
  visits: d.many.visitsTable({ from: d.usersTable.id, to: d.visitsTable.userId }),
},
authSessionsTable: {
  user: d.one.usersTable({ from: d.authSessionsTable.userId, to: d.usersTable.id }),
},
authAccountsTable: {
  user: d.one.usersTable({ from: d.authAccountsTable.userId, to: d.usersTable.id }),
},
```
