import { Stage } from "alchemy";
import { Effect, Equal, Match, Option, String } from "effect";

import type { Domain } from "./domain.js";

export const PRODUCTION_STAGE = "production";

export const isDevStage = String.startsWith("dev_");

export const isProductionStage = Equal.equals(PRODUCTION_STAGE);

export const stagedDomain = Effect.fnUntraced(function* (base: Domain) {
  const stage = yield* Stage;

  return Match.value(stage).pipe(
    Match.when(isDevStage, () => Option.none<string>()),
    Match.when("production", () => Option.some(base.name)),
    Match.orElse((stage) => Option.some(base.subdomain(stage).name)),
  );
});
