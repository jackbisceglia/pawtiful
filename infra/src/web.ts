import * as Cloudflare from "@alchemy.run/cloudflare";
import { exactOptionalFromOption as exactOptional } from "@pawtiful/core/lib/utils";
import { Effect } from "effect";

import { Api } from "./api.js";
import { domain } from "./domain.js";
import { stagedDomain } from "./stage.js";

const id = "Web";

// Vite has no Worker-style contract tag, so the factory and reference share one ID.
export const Web = {
  make: (rootDir: string) =>
    Cloudflare.Website.Vite(
      id,
      Effect.gen(function* () {
        const api = yield* Api;
        const staged = yield* stagedDomain(domain);

        return {
          rootDir,
          compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
          dev: { port: 4320, strictPort: true },
          ...exactOptional(staged, (domain) => ({ domain })),
          env: {
            API: api,
            VITE_API_URL_BASE: api.url.as<string>(),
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
