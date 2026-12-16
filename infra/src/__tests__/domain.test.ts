import * as Cloudflare from "@alchemy.run/cloudflare";
import { describe, expect, it } from "@effect/vitest";
import { Stage } from "alchemy";
import * as Provider from "alchemy/Provider";
import { Effect, Layer, Option } from "effect";

import { domain } from "../domain.js";
import { isDevStage, isProductionStage, stagedDomain } from "../stage.js";
import { Zone } from "../zone.js";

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

describe("Domain", () => {
  it("branches without changing valid labels or the original name", () => {
    const api = domain.subdomain("api");
    expect(api.subdomain("v2").name).toBe("v2.api.pawtiful.io");
    expect(api.subdomain("a--b").name).toBe("a--b.api.pawtiful.io");
    expect(api.name).toBe("api.pawtiful.io");
    expect(domain.name).toBe("pawtiful.io");
  });

  it("rejects empty and overlong labels after normalization", () => {
    expect(() => domain.subdomain("---")).toThrow();
    expect(() => domain.subdomain("a".repeat(64))).toThrow();
  });
});

describe("staged domains", () => {
  for (const { stage, api, web } of [
    { stage: "production", api: "api.pawtiful.io", web: "pawtiful.io" },
    {
      stage: "staging",
      api: "staging.api.pawtiful.io",
      web: "staging.pawtiful.io",
    },
    {
      stage: "pr_42",
      api: "pr-42.api.pawtiful.io",
      web: "pr-42.pawtiful.io",
    },
  ]) {
    it.effect(`sets the API and Web hostnames for ${stage}`, () =>
      Effect.gen(function* () {
        expect(yield* stagedDomain(domain.subdomain("api"))).toEqual(
          Option.some(api),
        );
        expect(yield* stagedDomain(domain)).toEqual(Option.some(web));
      }).pipe(Effect.provideService(Stage, stage)),
    );
  }

  it.effect("skips custom domains and zone lookup in dev", () =>
    Effect.gen(function* () {
      expect(yield* stagedDomain(domain)).toEqual(Option.none());
      expect(yield* stagedDomain(domain.subdomain("api"))).toEqual(
        Option.none(),
      );
      expect(yield* Zone).toBeUndefined();
    }).pipe(
      Effect.provideService(Stage, "dev_jack"),
      Effect.provide(EmptyProviders),
    ),
  );
});
