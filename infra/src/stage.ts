import { Stage } from "alchemy";
import { Effect, Equal, Match, Option, String } from "effect";

import type { Domain } from "./domain.js";

export const isDevStage = String.startsWith("dev_");

export const isProductionStage = Equal.equals("production");

export const stagedDomain = Effect.fnUntraced(function* (base: Domain) {
  const stage = yield* Stage;

  return Match.value(stage).pipe(
    Match.when(isDevStage, () => Option.none<string>()),
    Match.when(isProductionStage, () => Option.some(base.name)),
    Match.orElse((stage) => Option.some(base.subdomain(stage).name)),
  );
});
