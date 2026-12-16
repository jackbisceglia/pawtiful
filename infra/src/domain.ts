import * as Cloudflare from "@alchemy.run/cloudflare";
import { StringParts } from "@pawtiful/core/lib/string";
import { Stage } from "alchemy";
import { adopt } from "alchemy/AdoptPolicy";
import {
  Config,
  Duration,
  Effect,
  Match,
  Option,
  Schema,
  String,
} from "effect";

import { isDevStage, isProductionStage, PRODUCTION_STAGE } from "./stage.js";

export type Service = "api" | "web";

const ZONE_ID = "Domain";
const ManagedDomain = Effect.gen(function* () {
  const stage = yield* Stage;
  if (isDevStage(stage)) {
    return undefined;
  }

  const root = yield* Config.String("APP_DOMAIN").pipe(
    Config.option,
    Effect.orDie,
  );

  return Option.match(root, {
    onNone: () => undefined,
    onSome: (rootDomain) => ({ stage, rootDomain }),
  });
});

const decodeSubdomainLabel = Schema.decodeSync(
  Schema.String.check(Schema.isBetweenLength(1, 63)),
);

export const getServiceDomain = (
  service: Service,
  stage: string,
  rootDomain: string,
) => {
  const stagePrefix = isProductionStage(stage)
    ? undefined
    : decodeSubdomainLabel(String.kebabCase(stage));

  const servicePrefix = Match.value(service).pipe(
    Match.when("api", () => "api"),
    Match.when("web", () => undefined),
    Match.exhaustive,
  );

  return StringParts()
    .addNullable(stagePrefix)
    .addNullable(servicePrefix)
    .add(rootDomain)
    .make(".");
};

export const managedServiceDomain = (service: Service) =>
  Effect.map(
    ManagedDomain,
    (domain) =>
      domain && getServiceDomain(service, domain.stage, domain.rootDomain),
  );

export const Domain = Effect.gen(function* () {
  const domain = yield* ManagedDomain;
  if (!domain) {
    return undefined;
  }

  const { stage, rootDomain } = domain;
  if (!isProductionStage(stage)) {
    return yield* Cloudflare.Zone.Zone.ref(ZONE_ID, {
      stage: PRODUCTION_STAGE,
    });
  }

  const zone = yield* Cloudflare.Zone.Zone(ZONE_ID, {
    name: rootDomain,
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
