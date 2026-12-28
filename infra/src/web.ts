import * as Cloudflare from "@alchemy.run/cloudflare";
import { exactOptionalFromOption as exactOptional } from "@pawtiful/core/lib/utils";
import { ProviderMode } from "alchemy";
import { Effect } from "effect";

import { domain } from "./domain.js";
import { stagedDomain } from "./stage.js";

export const Web = {
  make: (rootDir: string) =>
    Cloudflare.Website.EffectUI(
      "Web",
      Effect.gen(function* () {
        const staged = yield* stagedDomain(domain);
        const mode = yield* ProviderMode.defaultProviderMode;

        return {
          rootDir,
          // alchemy dev workaround re: local cf settings: https://github.com/alchemy-run/alchemy/issues/3883#issuecomment-7281216027
          ...(mode === "local" && { assets: { runWorkerFirst: ["/"] } }),
          compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
          dev: { port: 4320, strictPort: true },
          env: { VITE_WEB_URL_BASE: Cloudflare.Worker.URL },
          ...exactOptional(staged, (domain) => ({ domain })),
        };
      }),
    ),
} as const;

export const bindWebUrl = (worker: Cloudflare.Worker, web: Cloudflare.Worker) =>
  worker.bind("WebUrl", {
    env: { VITE_WEB_URL_BASE: web.url.as<string>() },
  });
