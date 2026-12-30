import * as Cloudflare from "@alchemy.run/cloudflare";
import { describe, expect, it } from "@effect/vitest";
import { Stack } from "alchemy";
import * as Alchemist from "alchemy/Alchemist";
import * as Provider from "alchemy/Provider";
import { inMemoryState } from "alchemy/State";
import { Array, Effect, Layer, String } from "effect";

import { Api, bindApiService, bindApiUrl } from "../api.js";
import { bindWebUrl, Web } from "../web.js";

const workerAttributes = (id: string): Cloudflare.Worker["Attributes"] => {
  const name = String.toLowerCase(id);
  const url = `https://${name}.example.workers.dev`;

  return {
    workerId: `stub-${id}`,
    workerName: `pawtiful-${name}`,
    namespace: undefined,
    logpush: undefined,
    url,
    urls: [url],
    domain: undefined,
    tags: [],
    durableObjectNamespaces: {},
    accountId: "stub-account",
    routes: [],
    crons: [],
  };
};

describe("infra contract stack", () => {
  it.effect(
    "resolves the API and Web URLs when the Workers depend on each other",
    () =>
      Effect.gen(function* () {
        const bindingsByWorker = new Map<
          string,
          readonly Cloudflare.Worker["Binding"][]
        >();
        const WorkerProvider = Provider.effect(
          Cloudflare.Worker,
          Effect.succeed({
            precreate: ({ id }) => Effect.succeed(workerAttributes(id)),
            reconcile: ({ id, bindings }) => {
              bindingsByWorker.set(
                id,
                Array.map(bindings, (binding) => binding.data),
              );

              return Effect.succeed(workerAttributes(id));
            },
            delete: () => Effect.void,
          }),
        );

        const ProvidersLayer = Layer.effect(
          Cloudflare.Providers,
          Provider.collection([Cloudflare.Worker]),
        ).pipe(Layer.provideMerge(WorkerProvider));

        const ApiLive = Api.make(
          Api.props(import.meta.url),
          Effect.succeed({}),
        );

        const stackEffect = Effect.gen(function* () {
          const api = yield* Api;
          const web = yield* Web.make(".");

          yield* bindApiUrl(api, api);
          yield* bindWebUrl(api, web);

          yield* bindWebUrl(web, web);
          yield* bindApiUrl(web, api);
          yield* bindApiService(web, api);

          return {
            apiWorkerUrl: api.url,
            webWorkerUrl: web.url,
          };
        }).pipe(Effect.provide(ApiLive));

        const stack = Stack(
          "pawtiful",
          {
            providers: ProvidersLayer,
            state: inMemoryState(),
          },
          stackEffect,
        );

        const plan = yield* Alchemist.plan({
          stack,
          stage: "dev_test",
          operation: "deploy",
        });

        expect(plan.native.resources).toMatchObject({
          Api: { props: { dev: { port: 8080, strictPort: true } } },
          Web: {
            props: {
              dev: { port: 4320, strictPort: true },
              source: {
                provider: "@alchemy.run/frontend-frameworks/effect-ui/source",
              },
            },
          },
        });
        expect(plan.summary.create).toBe(2);
        expect(plan.native.cycleMembers.has(Api.LogicalId)).toBe(true);
        expect(plan.native.cycleMembers.has("Web")).toBe(true);

        const output = yield* Alchemist.apply(plan);

        expect(output).toEqual({
          apiWorkerUrl: "https://api.example.workers.dev",
          webWorkerUrl: "https://web.example.workers.dev",
        });

        expect(bindingsByWorker.get(Api.LogicalId)).toEqual(
          expect.arrayContaining([
            { env: { VITE_API_URL_BASE: output.apiWorkerUrl } },
            { env: { VITE_WEB_URL_BASE: output.webWorkerUrl } },
          ]),
        );

        expect(bindingsByWorker.get("Web")).toEqual(
          expect.arrayContaining([
            { env: { VITE_WEB_URL_BASE: output.webWorkerUrl } },
            { env: { VITE_API_URL_BASE: output.apiWorkerUrl } },
            {
              bindings: [
                { type: "service", name: "API", service: "pawtiful-api" },
              ],
            },
          ]),
        );
      }).pipe(Effect.provide(Alchemist.layer())),
  );
});
