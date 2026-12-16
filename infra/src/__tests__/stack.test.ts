import * as Cloudflare from "@alchemy.run/cloudflare";
import { describe, expect, it } from "@effect/vitest";
import { Stack } from "alchemy";
import * as Alchemist from "alchemy/Alchemist";
import * as Provider from "alchemy/Provider";
import { inMemoryState } from "alchemy/State";
import { Array, Effect, Layer, String } from "effect";

import { ApiWorker } from "../api.js";
import { Web } from "../web.js";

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

        const ApiWorkerLive = ApiWorker.make(
          ApiWorker.props(import.meta.url),
          Effect.as(Web.bindUrl, {}),
        );

        const stackEffect = Effect.gen(function* () {
          const apiWorker = yield* ApiWorker;
          const web = yield* Web.make(".");

          return {
            apiWorkerUrl: apiWorker.url,
            webWorkerUrl: web.url,
          };
        }).pipe(Effect.provide(ApiWorkerLive));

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
          ApiWorker: { props: { dev: { port: 8080, strictPort: true } } },
          Web: { props: { dev: { port: 4320, strictPort: true } } },
        });
        expect(plan.summary.create).toBe(2);
        expect(plan.native.cycleMembers.has(ApiWorker.LogicalId)).toBe(true);
        expect(plan.native.cycleMembers.has("Web")).toBe(true);

        const output = yield* Alchemist.apply(plan);

        expect(output).toEqual({
          apiWorkerUrl: "https://apiworker.example.workers.dev",
          webWorkerUrl: "https://web.example.workers.dev",
        });

        expect(workerBindings(ApiWorker.LogicalId)).toEqual(
          expect.arrayContaining([
            { type: "self_url", name: "VITE_API_URL_BASE" },
          ]),
        );

        expect(bindingsByWorker.get(ApiWorker.LogicalId)).toContainEqual(
          expect.objectContaining({
            env: {
              VITE_WEB_URL_BASE: "https://web.example.workers.dev",
            },
          }),
        );

        expect(workerBindings("Web")).toEqual(
          expect.arrayContaining([
            {
              type: "service",
              name: "API",
              service: "pawtiful-apiworker",
            },
            {
              type: "plain_text",
              name: "VITE_API_URL_BASE",
              text: "https://apiworker.example.workers.dev",
            },
          ]),
        );
      }).pipe(Effect.provide(Alchemist.layer())),
  );
});
