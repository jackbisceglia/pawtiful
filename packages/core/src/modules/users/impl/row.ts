import { Schema } from "effect";

import { User } from "../contract/schema.js";
import type { UserRow } from "../contract/sql.js";

export const fromRow = (row: UserRow) =>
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
