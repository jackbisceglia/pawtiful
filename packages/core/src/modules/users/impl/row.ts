import { Effect, Schema } from "effect";

import { exactOptional } from "../../../lib/utils.js";
import { User, UserInsert } from "../contract/schema.js";
import type { usersTable } from "../contract/sql.js";

export const fromRow = (row: typeof usersTable.$inferSelect) =>
  Schema.decodeEffect(User)({
    id: row.id,
    email: row.email,
    emailVerified: row.emailVerified,
    displayName: row.name,
    photo: row.image,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });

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
