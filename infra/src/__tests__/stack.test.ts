import * as Cloudflare from "@alchemy.run/cloudflare";
import { describe, expect, it } from "@effect/vitest";
import { Stack } from "alchemy";
import * as Alchemist from "alchemy/Alchemist";
import * as Provider from "alchemy/Provider";
import { inMemoryState } from "alchemy/State";
import { Array, Effect, Layer, String } from "effect";

import { ApiWorker, apiWorkerProps } from "../api.js";
import { Web } from "../web.js";

const makeWorkerAttrs = (id: string): Cloudflare.Worker["Attributes"] => ({
  workerId: `stub-${id}`,
  workerName: `pawtiful-${String.toLowerCase(id)}`,
  namespace: undefined,
  logpush: undefined,
  url: `https://${String.toLowerCase(id)}.example.workers.dev`,
  urls: [`https://${String.toLowerCase(id)}.example.workers.dev`],
  domain: undefined,
  tags: [],
  durableObjectNamespaces: {},
  accountId: "stub-account",
  routes: [],
  crons: [],
});

describe("infra contract stack", () => {
  it.effect(
    "resolves the API and Web URLs when the Workers depend on each other",
    () =>
      Effect.gen(function* () {
        const reconciledBindings = new Map<
          string,
          readonly Cloudflare.Worker["Binding"][]
        >();
        const workerBindings = (id: string) =>
          Array.flatMap(
            reconciledBindings.get(id) ?? [],
            (data) => data.bindings ?? [],
          );

        const StubWorkerProviderLayer = Provider.effect(
          Cloudflare.Worker,
          Effect.succeed({
            precreate: ({ id }) => Effect.succeed(makeWorkerAttrs(id)),
            reconcile: ({ id, bindings }) => {
              reconciledBindings.set(
                id,
                Array.map(bindings, (binding) => binding.data),
              );

              return Effect.succeed(makeWorkerAttrs(id));
            },
            delete: () => Effect.void,
          }),
        );

        const ProvidersLayer = Layer.effect(
          Cloudflare.Providers,
          Provider.collection([Cloudflare.Worker]),
        ).pipe(Layer.provideMerge(StubWorkerProviderLayer));

        const ApiWorkerLive = ApiWorker.make(
          apiWorkerProps(import.meta.url),
          Effect.gen(function* () {
            yield* Web.bindUrl;

            return {};
          }),
        );

        const TestWeb = Web.make(".");

        const stackEffect = Effect.gen(function* () {
          const apiWorker = yield* ApiWorker;
          const web = yield* TestWeb;

          return {
            apiWorkerUrl: apiWorker.url,
            webWorkerUrl: web.url,
          };
        }).pipe(Effect.provide(ApiWorkerLive));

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

        expect(plan.summary.create).toBe(2);
        expect(plan.native.cycleMembers.has(ApiWorker.LogicalId)).toBe(true);
        expect(plan.native.cycleMembers.has(Web.LogicalId)).toBe(true);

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

        expect(reconciledBindings.get(ApiWorker.LogicalId)).toContainEqual(
          expect.objectContaining({
            env: {
              VITE_WEB_URL_BASE: "https://web.example.workers.dev",
            },
          }),
        );

        expect(workerBindings(Web.LogicalId)).toEqual(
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
