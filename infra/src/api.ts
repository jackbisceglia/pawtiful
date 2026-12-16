import * as Cloudflare from "@alchemy.run/cloudflare";
import { exactOptional } from "@pawtiful/core/lib/utils";
import { Effect } from "effect";

import { workerDomain } from "./domain.js";

export class ApiWorker extends Cloudflare.Worker<
  ApiWorker,
  Cloudflare.WorkerShape
>()("ApiWorker") {
  static readonly props = Effect.fnUntraced(function* (main: string) {
    const domain = yield* workerDomain("api");

    return {
      main,
      compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
      dev: { port: 8080, strictPort: true },
      ...exactOptional(domain, (domain) => ({ domain })),
      env: { VITE_API_URL_BASE: Cloudflare.Worker.URL },
    } satisfies Cloudflare.WorkerProps;
  });
}
