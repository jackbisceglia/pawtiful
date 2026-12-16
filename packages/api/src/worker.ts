import * as Cloudflare from "@alchemy.run/cloudflare";
import { Database } from "@pawtiful/core/lib/database/service";
import { IdLayer } from "@pawtiful/core/lib/id/service";
import {
  EmailConfig,
  ResendConfig,
} from "@pawtiful/core/modules/emails/contract/config";
import { EventsLayer } from "@pawtiful/core/modules/events/impl/layer";
import { GuestsLayer } from "@pawtiful/core/modules/guests/impl/layer";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import { UsersLayer } from "@pawtiful/core/modules/users/impl/layer";
import { VisitsLayer } from "@pawtiful/core/modules/visits/impl/layer";
import { Api } from "@pawtiful/infra/api";
import { DatabaseHyperdrive } from "@pawtiful/infra/database";
import { Web } from "@pawtiful/infra/web";
import { ALCHEMY_PHASE } from "alchemy";
import { Platform } from "alchemy/Http";
import { Config, Effect, Layer } from "effect";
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

const ApiLive = Api.make(
  Api.props(import.meta.url),
  Effect.gen(function* () {
    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(DatabaseHyperdrive);

    // Alchemy captures these config reads as Worker bindings during initialization.
    yield* AuthConfig;
    yield* Config.option(EmailConfig);
    yield* Config.option(ResendConfig);

    // Defer handler setup because the Web URL is unavailable during planning.
    if ((yield* ALCHEMY_PHASE) === "plan") {
      yield* Web.bindUrl;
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
);

export default ApiLive;
