import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";

import { ApiWorker } from "./api.js";
import { workerDefaults } from "./worker.js";

const id = "Web";

// Vite has no Worker-style contract tag, so the factory and reference share one ID.
export const Web = {
  make: (rootDir: string) =>
    Cloudflare.Website.Vite(
      id,
      Effect.gen(function* () {
        const apiWorker = yield* ApiWorker;
        const defaults = yield* workerDefaults({ port: 4320 });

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
    const web = yield* Cloudflare.Worker.ref(id);

    // Web already depends on the API. A prop here would create a cycle during planning.
    yield* self.bind("WebUrl", {
      env: { VITE_WEB_URL_BASE: web.url.as<string>() },
    });
  }),
} as const;
