import { StringParts } from "@pawtiful/core/lib/string";
import { Stage } from "alchemy";
import { Config, Effect, Schema, String } from "effect";

import { isDevStage, isProductionStage } from "./stage.js";

export const AppDomain = Effect.gen(function* () {
  const stage = yield* Stage;
  if (isDevStage(stage)) {
    return undefined;
  }

  return yield* Config.String("APP_DOMAIN").pipe(
    Config.map((root) => ({ stage, root })),
    Config.withDefault(undefined),
    Effect.orDie,
  );
});

const stageLabel = Schema.decodeSync(
  Schema.String.check(Schema.isBetweenLength(1, 63)),
);

export const workerDomain = Effect.fnUntraced(function* (subdomain?: string) {
  const domain = yield* AppDomain;
  if (!domain) {
    return undefined;
  }

  const { stage, root } = domain;
  const prefix = isProductionStage(stage)
    ? undefined
    : stageLabel(String.kebabCase(stage));

  return StringParts().addPartsNullable(prefix, subdomain).add(root).make(".");
});
