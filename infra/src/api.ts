import * as Cloudflare from "@alchemy.run/cloudflare";
import { exactOptionalFromOption as exactOptional } from "@pawtiful/core/lib/utils";
import { Effect } from "effect";

import { domain } from "./domain.js";
import { stagedDomain } from "./stage.js";

const ApiDomain = domain.subdomain("api");

export class Api extends Cloudflare.Worker<Api, Cloudflare.WorkerShape>()(
  "Api",
) {
  static readonly props = Effect.fnUntraced(function* (main: string) {
    const staged = yield* stagedDomain(ApiDomain);

    return {
      main,
      compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
      dev: { port: 8080, strictPort: true },
      ...exactOptional(staged, (domain) => ({ domain })),
    } satisfies Cloudflare.WorkerProps;
  });
}

export const bindApiUrl = (worker: Cloudflare.Worker, api: Cloudflare.Worker) =>
  worker.bind("ApiUrl", {
    env: { VITE_API_URL_BASE: api.url.as<string>() },
  });

export const bindApiService = (
  worker: Cloudflare.Worker,
  api: Cloudflare.Worker,
) =>
  worker.bind("ApiService", {
    bindings: [{ type: "service", name: "API", service: api.workerName }],
  });
