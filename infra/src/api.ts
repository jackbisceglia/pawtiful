import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";

import { workerSettings } from "./worker.js";

export const apiWorkerProps = Effect.fnUntraced(function* (main: string) {
  const settings = yield* workerSettings("api");

  return {
    main,
    ...settings,
    env: { VITE_API_URL_BASE: Cloudflare.Worker.URL },
  };
});

export class ApiWorker extends Cloudflare.Worker<
  ApiWorker,
  Cloudflare.WorkerShape
>()("ApiWorker") {}
