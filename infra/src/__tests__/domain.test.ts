import * as Cloudflare from "@alchemy.run/cloudflare";
import { describe, expect, it } from "@effect/vitest";
import { Stage } from "alchemy";
import * as Provider from "alchemy/Provider";
import { ConfigProvider, Effect, Layer } from "effect";

import { Domain } from "../domain.js";
import { isDevStage, isProductionStage } from "../stage.js";
import { workerSettings } from "../worker.js";

const EmptyProviders = Layer.effect(
  Cloudflare.Providers,
  Provider.collection([]),
);

describe("stage helpers", () => {
  it("identifies dev and production stages", () => {
    expect(isDevStage("dev_jack")).toBe(true);
    expect(isDevStage("dev_jack_feature")).toBe(true);
    expect(isDevStage("staging")).toBe(false);
    expect(isDevStage("production")).toBe(false);

    expect(isProductionStage("production")).toBe(true);
    expect(isProductionStage("staging")).toBe(false);
  });
});

describe("Worker settings", () => {
  for (const { stage, api, web } of [
    { stage: "production", api: "api.pawtiful.app", web: "pawtiful.app" },
    {
      stage: "staging",
      api: "staging.api.pawtiful.app",
      web: "staging.pawtiful.app",
    },
    {
      stage: "pr_42",
      api: "pr-42.api.pawtiful.app",
      web: "pr-42.pawtiful.app",
    },
  ]) {
    it.effect(`sets the API and Web hostnames for ${stage}`, () =>
      Effect.gen(function* () {
        expect(yield* workerSettings("api")).toMatchObject({ domain: api });
        expect(yield* workerSettings("web")).toMatchObject({ domain: web });
      }).pipe(
        Effect.provideService(Stage, stage),
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({ APP_DOMAIN: "pawtiful.app" }),
          ),
        ),
      ),
    );
  }

  for (const { stage, config, reason } of [
    {
      stage: "dev_jack",
      config: { APP_DOMAIN: "pawtiful.app" },
      reason: "in dev",
    },
    { stage: "production", config: {}, reason: "without APP_DOMAIN" },
  ]) {
    it.effect(`skips Cloudflare Zone lookup ${reason}`, () =>
      Effect.gen(function* () {
        const api = yield* workerSettings("api");
        const web = yield* workerSettings("web");

        expect(api.dev).toEqual({ port: 8080, strictPort: true });
        expect(web.dev).toEqual({ port: 4320, strictPort: true });
        expect(api).not.toHaveProperty("domain");
        expect(web).not.toHaveProperty("domain");
        expect(yield* Domain).toBeUndefined();
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            EmptyProviders,
            Layer.succeed(Stage, stage),
            ConfigProvider.layer(ConfigProvider.fromUnknown(config)),
          ),
        ),
      ),
    );
  }
});
