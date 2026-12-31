import * as Cloudflare from "@alchemy.run/cloudflare";
import { describe, expect, it } from "@effect/vitest";
import { Stage } from "alchemy";
import * as Provider from "alchemy/Provider";
import { Effect, Layer, Option } from "effect";

import { Api } from "../api.js";
import { domain } from "../domain.js";
import { isDevStage, isProductionStage, stagedDomain } from "../stage.js";
import { Zone } from "../zone.js";

const EmptyProvidersLayer = Layer.effect(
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
    expect(api.subdomain("v2").name).toBe("v2.api.pawtiful.fyi");
    expect(api.subdomain("a--b").name).toBe("a--b.api.pawtiful.fyi");
    expect(api.name).toBe("api.pawtiful.fyi");
    expect(domain.name).toBe("pawtiful.fyi");
  });

  it("rejects empty and overlong labels after normalization", () => {
    expect(() => domain.subdomain("---")).toThrow();
    expect(() => domain.subdomain("a".repeat(64))).toThrow();
  });
});

describe("staged domains", () => {
  for (const { stage, api, web } of [
    { stage: "production", api: "api.pawtiful.fyi", web: "pawtiful.fyi" },
    {
      stage: "staging",
      api: "staging.api.pawtiful.fyi",
      web: "staging.pawtiful.fyi",
    },
    {
      stage: "pr_42",
      api: "pr-42.api.pawtiful.fyi",
      web: "pr-42.pawtiful.fyi",
    },
  ]) {
    it.effect(`sets the API and Web hostnames for ${stage}`, () =>
      Effect.gen(function* () {
        expect(yield* Api.props("main.ts")).toMatchObject({ domain: api });
        expect(yield* stagedDomain(domain)).toEqual(Option.some(web));
      }).pipe(Effect.provideService(Stage, stage)),
    );
  }

  it.effect("skips custom domains and zone lookup in dev", () =>
    Effect.gen(function* () {
      expect(yield* stagedDomain(domain)).toEqual(Option.none());
      expect(yield* Api.props("main.ts")).not.toHaveProperty("domain");
      expect(yield* Zone).toBeUndefined();
    }).pipe(
      Effect.provideService(Stage, "dev_jack"),
      Effect.provide(EmptyProvidersLayer),
    ),
  );
});
