import * as Cloudflare from "@alchemy.run/cloudflare";
import { describe, expect, it } from "@effect/vitest";
import { Stack } from "alchemy";
import * as Alchemist from "alchemy/Alchemist";
import * as Provider from "alchemy/Provider";
import { inMemoryState } from "alchemy/State";
import { Array, Effect, Layer, String } from "effect";

import { Api, bindApiUrl } from "../api.js";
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
        const workerBindings = (id: string) =>
          Array.flatMap(
            bindingsByWorker.get(id) ?? [],
            (data) => data.bindings ?? [],
          );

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

        const Providers = Layer.effect(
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

          return {
            apiWorkerUrl: api.url,
            webWorkerUrl: web.url,
          };
        }).pipe(Effect.provide(ApiLive));

        const stack = Stack(
          "pawtiful",
          {
            providers: Providers,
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
          Web: { props: { dev: { port: 4320, strictPort: true } } },
        });
        expect(plan.summary.create).toBe(2);
        expect(plan.native.cycleMembers.has(Api.LogicalId)).toBe(true);
        expect(plan.native.cycleMembers.has("Web")).toBe(true);

        const output = yield* Alchemist.apply(plan);

        expect(output).toEqual({
          apiWorkerUrl: "https://api.example.workers.dev",
          webWorkerUrl: "https://web.example.workers.dev",
        });

        expect(workerBindings(Api.LogicalId)).toEqual(
          expect.arrayContaining([
            {
              type: "plain_text",
              name: "VITE_API_URL_BASE",
              text: "https://api.example.workers.dev",
            },
            {
              type: "plain_text",
              name: "VITE_WEB_URL_BASE",
              text: "https://web.example.workers.dev",
            },
          ]),
        );

        expect(workerBindings("Web")).toEqual(
          expect.arrayContaining([
            {
              type: "service",
              name: "API",
              service: "pawtiful-api",
            },
            {
              type: "plain_text",
              name: "VITE_API_URL_BASE",
              text: "https://api.example.workers.dev",
            },
          ]),
        );
      }).pipe(Effect.provide(Alchemist.layer())),
  );
});
