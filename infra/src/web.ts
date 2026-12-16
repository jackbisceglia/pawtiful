import * as Cloudflare from "@alchemy.run/cloudflare";
import { exactOptionalFromOption as exactOptional } from "@pawtiful/core/lib/utils";
import { Effect } from "effect";

import { Api } from "./api.js";
import { domain } from "./domain.js";
import { stagedDomain } from "./stage.js";

export const Web = {
  make: (rootDir: string) =>
    Cloudflare.Website.Vite(
      "Web",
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
} as const;

export const bindWebUrl = (worker: Cloudflare.Worker, web: Cloudflare.Worker) =>
  worker.bind("WebUrl", {
    bindings: [
      {
        type: "plain_text",
        name: "VITE_WEB_URL_BASE",
        text: web.url.as<string>(),
      },
    ],
  });
