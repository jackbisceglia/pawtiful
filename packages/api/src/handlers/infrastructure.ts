import { Effect } from "effect";

/** `Effect.catchTags` cases that turn database and decoding failures into defects, so the Worker answers with an opaque 500 and logs the cause. */
export const infrastructureDefects = {
  EffectDrizzleQueryError: Effect.die,
  SqlError: Effect.die,
  SchemaError: Effect.die,
};
