import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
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
