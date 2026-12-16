import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";

import { ApiWorker } from "./api.js";
import { serviceWorkerDefaults } from "./worker.js";

const WEB_LOGICAL_ID = "Web";
const webRef = Cloudflare.Worker.ref(WEB_LOGICAL_ID);

// Cloudflare.Website.Vite lacks Worker's contract-tag .make() API.
export const Web = {
  LogicalId: WEB_LOGICAL_ID,
  make: (rootDir: string) =>
    Cloudflare.Website.Vite(
      WEB_LOGICAL_ID,
      Effect.gen(function* () {
        const apiWorker = yield* ApiWorker;
        const defaults = yield* serviceWorkerDefaults("web");

        return {
          rootDir,
          ...defaults,
          env: {
            API: apiWorker,
            VITE_API_URL_BASE: apiWorker.url.as<string>(),
          },
        };
      }),
    ),
  bindUrl: Effect.gen(function* () {
    const self = yield* Cloudflare.Worker;
    const web = yield* webRef;

    // Use self.bind rather than props so Alchemy breaks the ApiWorker/Web cycle.
    yield* self.bind("WebUrl", {
      env: { VITE_WEB_URL_BASE: web.url.as<string>() },
    });
  }),
} as const;
