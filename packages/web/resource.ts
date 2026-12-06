import * as Cloudflare from "@alchemy.run/cloudflare";
import ApiWorker from "@pawtiful/api/worker";
import { Stage } from "alchemy";
import { Effect } from "effect";
import { fileURLToPath } from "node:url";

export default class Web extends Cloudflare.Website.Vite<Web>()(
  "Web",
  Effect.gen(function* () {
    const stage = yield* Stage;
    const apiWorker = yield* ApiWorker;

    return {
      name: `pawtiful-web-${stage}`,
      rootDir: fileURLToPath(new URL(".", import.meta.url)),
      compatibility: {
        date: "2026-06-02",
        flags: ["nodejs_compat"],
      },
      dev: { port: 4320, strictPort: true },
      env: {
        API: apiWorker,
        VITE_API_URL_BASE: apiWorker.url.as<string>(),
      },
    };
  }),
) {}

/** Late-binds Web's resolved public URL without creating a props-level cycle. */
export const bindWebUrl = (worker: Cloudflare.Worker, web: Web) =>
  worker.bind("WebUrl", {
    bindings: [
      {
        type: "plain_text",
        name: "VITE_WEB_URL_BASE",
        text: web.url.as<string>(),
      },
    ],
  });
