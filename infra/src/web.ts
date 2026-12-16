import * as Cloudflare from "@alchemy.run/cloudflare";
import { exactOptional } from "@pawtiful/core/lib/utils";
import { Effect } from "effect";

import { ApiWorker } from "./api.js";
import { workerDomain } from "./domain.js";

const id = "Web";

// Vite has no Worker-style contract tag, so the factory and reference share one ID.
export const Web = {
  make: (rootDir: string) =>
    Cloudflare.Website.Vite(
      id,
      Effect.gen(function* () {
        const apiWorker = yield* ApiWorker;
        const domain = yield* workerDomain();

        return {
          rootDir,
          compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
          dev: { port: 4320, strictPort: true },
          ...exactOptional(domain, (domain) => ({ domain })),
          env: {
            API: apiWorker,
            VITE_API_URL_BASE: apiWorker.url.as<string>(),
          },
        };
      }),
    ),
  bindUrl: Effect.gen(function* () {
    const self = yield* Cloudflare.Worker;
    const web = yield* Cloudflare.Worker.ref(id);

    // Web already depends on the API. A prop here would create a cycle during planning.
    yield* self.bind("WebUrl", {
      env: { VITE_WEB_URL_BASE: web.url.as<string>() },
    });
  }),
} as const;
