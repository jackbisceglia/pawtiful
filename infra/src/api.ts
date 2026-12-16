import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect, Option } from "effect";

import { domain } from "./domain.js";
import { stagedDomain } from "./stage.js";

export class ApiWorker extends Cloudflare.Worker<
  ApiWorker,
  Cloudflare.WorkerShape
>()("ApiWorker") {
  static readonly props = Effect.fnUntraced(function* (main: string) {
    const hostname = yield* stagedDomain(domain.subdomain("api"));

    return {
      main,
      compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
      dev: { port: 8080, strictPort: true },
      ...Option.match(hostname, {
        onNone: () => ({}),
        onSome: (domain) => ({ domain }),
      }),
      env: { VITE_API_URL_BASE: Cloudflare.Worker.URL },
    } satisfies Cloudflare.WorkerProps;
  });
}
