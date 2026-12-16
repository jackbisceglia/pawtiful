import * as Cloudflare from "@alchemy.run/cloudflare";
import { describe, expect, it } from "@effect/vitest";
import { Stage } from "alchemy";
import * as Provider from "alchemy/Provider";
import { ConfigProvider, Effect, Layer } from "effect";

import { Domain, getServiceDomain, managedServiceDomain } from "../domain.js";
import { isDevStage, isProductionStage } from "../stage.js";

const EmptyCloudflareProvidersLayer = Layer.effect(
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

describe("staged domains", () => {
  it("computes service hostnames for production and preview stages", () => {
    expect(getServiceDomain("web", "production", "pawtiful.app")).toBe(
      "pawtiful.app",
    );
    expect(getServiceDomain("api", "production", "pawtiful.app")).toBe(
      "api.pawtiful.app",
    );
    expect(getServiceDomain("web", "staging", "pawtiful.app")).toBe(
      "staging.pawtiful.app",
    );
    expect(getServiceDomain("api", "staging", "pawtiful.app")).toBe(
      "staging.api.pawtiful.app",
    );
    expect(getServiceDomain("api", "pr_42", "pawtiful.app")).toBe(
      "pr-42.api.pawtiful.app",
    );
  });

  it.effect("uses the configured domain for preview Workers", () =>
    Effect.gen(function* () {
      expect(yield* managedServiceDomain("api")).toBe("pr-42.api.pawtiful.app");
      expect(yield* managedServiceDomain("web")).toBe("pr-42.pawtiful.app");
    }).pipe(
      Effect.provideService(Stage, "pr_42"),
      Effect.provide(
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({ APP_DOMAIN: "pawtiful.app" }),
        ),
      ),
    ),
  );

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
        expect(yield* managedServiceDomain("api")).toBeUndefined();
        expect(yield* managedServiceDomain("web")).toBeUndefined();
        expect(yield* Domain).toBeUndefined();
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            EmptyCloudflareProvidersLayer,
            Layer.succeed(Stage, stage),
            ConfigProvider.layer(ConfigProvider.fromUnknown(config)),
          ),
        ),
      ),
    );
  }
});
