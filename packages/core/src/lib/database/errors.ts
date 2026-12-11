import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import { Cause, Option, Predicate } from "effect";
import type { SqlError } from "effect/sql/SqlError";

export { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
export { SqlError } from "effect/sql/SqlError";

/**
 * Failures from the `Database` service.
 *
 * Both are tagged schema errors: Drizzle fails queries with
 * `EffectDrizzleQueryError` (carrying the SQL, params and driver cause) and
 * transactions add `SqlError` for BEGIN/COMMIT/ROLLBACK failures. Use them
 * directly in service signatures and recover with `Effect.catchTag` only
 * where a boundary has a truthful response (for example, a unique violation
 * becoming a domain conflict). `Effect.fn` spans already name the operation.
 */
export type DatabaseError = EffectDrizzleQueryError | SqlError;

export type PostgresErrorCode =
  (typeof PostgresErrorCode)[keyof typeof PostgresErrorCode];

/** PostgreSQL SQLSTATE codes that services translate into domain errors. */
export const PostgresErrorCode = {
  UniqueViolation: "23505",
  ForeignKeyViolation: "23503",
  CheckViolation: "23514",
} as const;

export type ConstraintViolation = {
  readonly code: string;
  readonly constraint: string | undefined;
};

const SQLSTATE_PATTERN = /^[0-9A-Z]{5}$/;
const MAX_CAUSE_DEPTH = 6;

/**
 * Finds the PostgreSQL driver error beneath a failed query and returns its
 * SQLSTATE `code` and violated `constraint` name.
 *
 * The chain is `EffectDrizzleQueryError` -> Effect `Cause` -> `SqlError` ->
 * reason (e.g. `UniqueViolation`) -> driver error carrying `code`.
 */
export const constraintViolation = (
  error: EffectDrizzleQueryError,
): Option.Option<ConstraintViolation> => {
  let current: unknown = error.cause;

  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth++) {
    if (Cause.isCause(current)) current = Cause.squash(current);
    if (!Predicate.isObject(current)) return Option.none();

    if (
      Predicate.hasProperty(current, "code") &&
      Predicate.isString(current.code) &&
      SQLSTATE_PATTERN.test(current.code)
    ) {
      const constraint =
        Predicate.hasProperty(current, "constraint") &&
        Predicate.isString(current.constraint)
          ? current.constraint
          : undefined;

      return Option.some({ code: current.code, constraint });
    }

    current = Predicate.hasProperty(current, "cause")
      ? current.cause
      : undefined;
  }

  return Option.none();
};

/** True when `error` violated the named constraint with the given SQLSTATE. */
export const isConstraintViolation = (
  error: EffectDrizzleQueryError,
  code: PostgresErrorCode,
  constraint: string,
): boolean =>
  Option.match(constraintViolation(error), {
    onNone: () => false,
    onSome: (violation) =>
      violation.code === code && violation.constraint === constraint,
  });
