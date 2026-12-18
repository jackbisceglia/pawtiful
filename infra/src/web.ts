import * as Cloudflare from "@alchemy.run/cloudflare";
import { exactOptionalFromOption as exactOptional } from "@pawtiful/core/lib/utils";
import { Effect } from "effect";

import { domain } from "./domain.js";
import { stagedDomain } from "./stage.js";

export const Web = {
  make: (rootDir: string) =>
    Cloudflare.Website.Vite(
      "Web",
      Effect.gen(function* () {
        const staged = yield* stagedDomain(domain);

        return {
          rootDir,
          assets: { notFoundHandling: "single-page-application" as const },
          compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
          dev: { port: 4320, strictPort: true },
          ...exactOptional(staged, (domain) => ({ domain })),
        };
      }),
    ),
} as const;

export const bindWebUrl = (worker: Cloudflare.Worker, web: Cloudflare.Worker) =>
  worker.bind("WebUrl", {
    env: { VITE_WEB_URL_BASE: web.url.as<string>() },
  });
