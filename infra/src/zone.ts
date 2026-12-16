import * as Cloudflare from "@alchemy.run/cloudflare";
import { Stage } from "alchemy";
import { adopt } from "alchemy/AdoptPolicy";
import { Duration, Effect } from "effect";

import { domain } from "./domain.js";
import { isDevStage, isProductionStage, PRODUCTION_STAGE } from "./stage.js";

const ZONE_ID = "Domain";

export const Zone = Effect.gen(function* () {
  const stage = yield* Stage;
  if (isDevStage(stage)) {
    return undefined;
  }

  if (!isProductionStage(stage)) {
    return yield* Cloudflare.Zone.Zone.ref(ZONE_ID, {
      stage: PRODUCTION_STAGE,
    });
  }

  const zone = yield* Cloudflare.Zone.Zone(ZONE_ID, {
    name: domain.name,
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
