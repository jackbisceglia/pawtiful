import { Effect, Schema } from "effect";

import { exactOptional } from "../../../lib/utils.js";
import { User, UserInsert } from "../contract/schema.js";
import type { usersTable } from "../contract/sql.js";

type UserRow = typeof usersTable.$inferSelect;

/**
 * Decodes a `users` row into a validated domain `User`, mapping Better Auth's
 * native `name` / `image` columns to `displayName` / `photo`.
 */
export const fromRow = (
  row: UserRow,
): Effect.Effect<User, Schema.SchemaError> => {
  const encoded: typeof User.Encoded = {
    id: row.id,
    email: row.email,
    emailVerified: row.emailVerified,
    displayName: row.name,
    photo: row.image,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };

  return Schema.decodeEffect(User)(encoded);
};

/** Encodes a `UserInsert` into the `users` column shape (Better Auth names). */
export const toInsert = (
  input: UserInsert,
): Effect.Effect<typeof usersTable.$inferInsert, Schema.SchemaError> =>
  Schema.encodeEffect(UserInsert)(input).pipe(
    Effect.map((encoded) => ({
      id: encoded.id,
      email: encoded.email,
      name: encoded.displayName,
      ...exactOptional(encoded.emailVerified, (emailVerified) => ({
        emailVerified,
      })),
      ...exactOptional(encoded.photo, (photo) => ({ image: photo })),
    })),
  );
