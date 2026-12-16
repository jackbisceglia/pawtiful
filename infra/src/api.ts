import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";

import { workerDefaults } from "./worker.js";

export class ApiWorker extends Cloudflare.Worker<
  ApiWorker,
  Cloudflare.WorkerShape
>()("ApiWorker") {
  static readonly props = Effect.fnUntraced(function* (main: string) {
    const defaults = yield* workerDefaults({ port: 8080, subdomain: "api" });

    return {
      main,
      ...defaults,
      env: { VITE_API_URL_BASE: Cloudflare.Worker.URL },
    };
  });
}
