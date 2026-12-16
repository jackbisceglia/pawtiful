import * as Cloudflare from "@alchemy.run/cloudflare";
import { DatabaseHyperdrive } from "@pawtiful/core/lib/database/clients/postgres/resource";
import { Database } from "@pawtiful/core/lib/database/service";
import { IdLayer } from "@pawtiful/core/lib/id/service";
import { EventsLayer } from "@pawtiful/core/modules/events/impl/layer";
import { GuestsLayer } from "@pawtiful/core/modules/guests/impl/layer";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import { UsersLayer } from "@pawtiful/core/modules/users/impl/layer";
import { VisitsLayer } from "@pawtiful/core/modules/visits/impl/layer";
import { ALCHEMY_PHASE } from "alchemy";
import { Platform } from "alchemy/Http";
import { Effect, Layer } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { createAuthLayerFromHyperdriveResource } from "./auth/auth.js";
import { AuthConfig } from "./auth/config.js";
import { HttpApiLayer } from "./index.js";

const ApiBaseLayer = IdLayer.pipe(Layer.provide(SecureRandom.layerWebCrypto));

const DomainServicesLayer = Layer.mergeAll(
  UsersLayer,
  GuestsLayer,
  LocationsLayer,
).pipe(Layer.provideMerge(VisitsLayer), Layer.provide(EventsLayer));

const WorkerLayer = Cloudflare.Hyperdrive.ConnectBinding;

export default class ApiWorker extends Cloudflare.Worker<ApiWorker>()(
  "ApiWorker",
  Effect.succeed({
    main: import.meta.url,
    compatibility: { date: "2026-06-02", flags: ["nodejs_compat"] },
    dev: { port: 8080, strictPort: true },
  }),
  Effect.gen(function* () {
    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(DatabaseHyperdrive);

    yield* AuthConfig;

    // Defer handler setup because the Web URL is unavailable during planning.
    if ((yield* ALCHEMY_PHASE) === "plan") {
      return { fetch: Effect.succeed(HttpServerResponse.empty()) };
    }

    const DatabaseLayer = Database.layerHyperdrive(hyperdrive);
    const AuthLayer = createAuthLayerFromHyperdriveResource(hyperdrive);
    const ApiServicesLayer = Layer.merge(AuthLayer, DomainServicesLayer).pipe(
      Layer.provide([DatabaseLayer, ApiBaseLayer]),
    );

    const ApiWorkerLayer = HttpApiLayer.pipe(
      Layer.provide([ApiServicesLayer, Platform]),
    );

    const handler = yield* Effect.orDie(
      HttpRouter.toHttpEffect(ApiWorkerLayer),
    );

    return {
      fetch: handler,
    };
  }).pipe(Effect.provide(WorkerLayer)),
) {}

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
