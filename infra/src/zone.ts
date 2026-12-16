import * as Cloudflare from "@alchemy.run/cloudflare";
import { adopt } from "alchemy/AdoptPolicy";
import { Duration, Effect } from "effect";

import { AppDomain } from "./domain.js";
import { isProductionStage, PRODUCTION_STAGE } from "./stage.js";

const ZONE_ID = "Domain";

export const Zone = Effect.gen(function* () {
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
