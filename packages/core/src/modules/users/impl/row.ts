import { Effect, Schema } from "effect";

import { exactOptional } from "../../../lib/utils.js";
import { User, UserInsert } from "../contract/schema.js";
import type { usersTable } from "../contract/sql.js";

const decodeUser = Schema.decodeEffect(User);
const encodeUserInsert = Schema.encodeEffect(UserInsert);

/**
 * Decodes a `users` row into a `User`, mapping Better Auth's `name` / `image`
 * columns to `displayName` / `photo`.
 */
export const fromRow = (row: typeof usersTable.$inferSelect) => {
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

  return decodeUser(encoded);
};

/** Encodes a `UserInsert` into the `users` columns (Better Auth names). */
export const toInsert = (
  input: UserInsert,
): Effect.Effect<typeof usersTable.$inferInsert, Schema.SchemaError> =>
  encodeUserInsert(input).pipe(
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
