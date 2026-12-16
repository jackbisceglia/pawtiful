import * as Cloudflare from "@alchemy.run/cloudflare";
import { StringParts } from "@pawtiful/core/lib/string";
import { Stage } from "alchemy";
import { adopt } from "alchemy/AdoptPolicy";
import { Config, Duration, Effect, Schema, String } from "effect";

import { isDevStage, isProductionStage, PRODUCTION_STAGE } from "./stage.js";

const ZONE_ID = "Domain";
const AppDomain = Effect.gen(function* () {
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

export const workerDomain = Effect.fnUntraced(function* (
  subdomain: string | undefined,
) {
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

export const Domain = Effect.gen(function* () {
  const domain = yield* AppDomain;
  if (!domain) {
    return undefined;
  }

  const { stage, root } = domain;
  if (!isProductionStage(stage)) {
    return yield* Cloudflare.Zone.Zone.ref(ZONE_ID, {
      stage: PRODUCTION_STAGE,
    });
  }

  const zone = yield* Cloudflare.Zone.Zone(ZONE_ID, {
    name: root,
  }).pipe(adopt());

  yield* Cloudflare.Zone.Setting("AlwaysUseHttps", {
    zoneId: zone.zoneId,
    settingId: "always_use_https",
    value: "on",
  });

  yield* Cloudflare.Zone.Setting("StrictTransportSecurity", {
    zoneId: zone.zoneId,
    settingId: "security_header",
    value: {
      strictTransportSecurity: {
        enabled: true,
        includeSubdomains: false,
        maxAge: Duration.toSeconds("30 days"),
        nosniff: true,
        preload: false,
      },
    },
  });

  return zone;
});
