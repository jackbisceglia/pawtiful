import * as Cloudflare from "@alchemy.run/cloudflare";
import { DatabaseHyperdrive } from "@pawtiful/core/lib/database/clients/postgres/resource";
import { createDatabaseLayerFromHyperdriveResource } from "@pawtiful/core/lib/database/service";
import { IdLayer } from "@pawtiful/core/lib/id/service";
import { ALCHEMY_PHASE } from "alchemy";
import { Platform } from "alchemy/Http";
import { Effect, Layer } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { createAuthLayerFromHyperdriveResource } from "./auth/auth.js";
import { AuthConfig } from "./auth/config.js";
import { HttpApiLayer } from "./index.js";

const ApiBaseLayer = IdLayer.pipe(Layer.provide(SecureRandom.layerWebCrypto));

const WorkerLayer = Cloudflare.Hyperdrive.ConnectBinding;

export default class ApiWorker extends Cloudflare.Worker<ApiWorker>()(
  "ApiWorker",
  Effect.succeed({
    main: import.meta.url,
    compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
    dev: { port: 8080, strictPort: true },
  }),
  Effect.gen(function* () {
    // Resources
    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(DatabaseHyperdrive);

    // Read deferred auth config during init so Alchemy binds it to the Worker.
    yield* AuthConfig;

    // The Stack binds the Web URL after the API Worker is declared.
    if ((yield* ALCHEMY_PHASE) === "plan") {
      return { fetch: Effect.succeed(HttpServerResponse.empty()) };
    }

    const DatabaseLayer = createDatabaseLayerFromHyperdriveResource(hyperdrive);
    const AuthLayer = createAuthLayerFromHyperdriveResource(hyperdrive);
    const ApiServicesLayer = AuthLayer.pipe(
      Layer.provideMerge(ApiBaseLayer.pipe(Layer.provideMerge(DatabaseLayer))),
    );

    const ApiWorkerLayer = HttpApiLayer.pipe(
      Layer.provide([ApiServicesLayer, Platform]),
    );

    // Compile the router once during Worker initialization rather than per request.
    const handler = yield* Effect.orDie(
      HttpRouter.toHttpEffect(ApiWorkerLayer),
    );

    return {
      fetch: handler,
    };
  }).pipe(Effect.provide(WorkerLayer)),
) {}

/**
 * Binds the API's resolved public URL into a Worker's environment.
 */
export const bindApiUrl = (worker: Cloudflare.Worker, api: Cloudflare.Worker) =>
  worker.bind("ApiUrl", {
    bindings: [
      {
        type: "plain_text",
        name: "VITE_API_URL_BASE",
        text: api.url.as<string>(),
      },
    ],
  });
