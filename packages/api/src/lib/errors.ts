import type { DatabaseError } from "@pawtiful/core/lib/database/errors";
import { Effect, type Schema } from "effect";

export const dieOnInfrastructureError = <A, E, R>(
  effect: Effect.Effect<A, E | DatabaseError | Schema.SchemaError, R>,
) =>
  Effect.catchTag(
    effect,
    ["EffectDrizzleQueryError", "SqlError", "SchemaError"],
    Effect.die,
  );
