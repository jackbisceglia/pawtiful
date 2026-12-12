import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import type { SqlError } from "effect/sql/SqlError";

export type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
export type { SqlError } from "effect/sql/SqlError";

// Transaction control can fail with SqlError even when all queries succeed.
export type DatabaseError = EffectDrizzleQueryError | SqlError;

export type PostgresErrorCode =
  (typeof PostgresErrorCode)[keyof typeof PostgresErrorCode];

export const PostgresErrorCode = {
  UniqueViolation: "23505",
  ForeignKeyViolation: "23503",
  CheckViolation: "23514",
} as const;

export type ConstraintViolation = {
  readonly code: string;
  readonly constraint: string | undefined;
};
