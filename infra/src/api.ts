import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";

import { serviceWorkerDefaults } from "./worker.js";

export const apiWorkerProps = Effect.fnUntraced(function* (main: string) {
  const defaults = yield* serviceWorkerDefaults("api");

  return {
    main,
    ...defaults,
    env: { VITE_API_URL_BASE: Cloudflare.Worker.URL },
  };
});

export class ApiWorker extends Cloudflare.Worker<
  ApiWorker,
  Cloudflare.WorkerShape
>()("ApiWorker") {}
