import { Locations } from "@pawtiful/catalog/locations";
import { Array, Effect, Layer, Option } from "effect";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer } from "../lib/api/layer.js";
import { Routes } from "../routes/index.js";
import { fakeAuth } from "./auth.js";

const griggsPark = Option.getOrThrow(Array.head(Locations));

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);
  vi.stubGlobal("fetch", () =>
    Promise.resolve(
      Response.json([{ ...griggsPark, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" }]),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const flyerOf = (id: string) => {
  const route = Routes.Flyer({ params: { id } });

  return {
    page: Play.make(App, { route }),
    TestLayer: Layer.mergeAll(
      TestHost.layer(),
      TestHtmlHost.layer(),
      Router.memory({ routes: Routes, url: Routes.Flyer.href({ params: { id } }) }),
      ApiClientLayer,
      // Anyone can print a flyer, so it must not wait for the session.
      fakeAuth(() => Effect.never),
    ),
  };
};

it("prints a Location's flyer without waiting for the session", () => {
  const print = vi.fn();
  vi.stubGlobal("window", { print });
  const { page, TestLayer } = flyerOf(griggsPark.id);

  return Effect.gen(function* () {
    const flyer = yield* page;

    yield* flyer.expect(Locator.tag("h1")).toHaveText("Heading to Griggs Park? Tell the other dogs.");
    yield* flyer.expect(Locator.className("flyer__url")).toHaveText("pawtiful.fyi/parks");
    yield* flyer.expect(Locator.attr("aria-label", "QR code for the Griggs Park schedule")).toExist();
    expect(print).not.toHaveBeenCalled();

    yield* flyer.click("Print flyer");
    expect(print).toHaveBeenCalledOnce();
  }).pipe(Effect.scoped, Effect.provide(TestLayer), Effect.runPromise);
});

it("has nothing to print for a Location that doesn’t exist", () => {
  const { page, TestLayer } = flyerOf("missing-park");

  return Effect.gen(function* () {
    const flyer = yield* page;

    yield* flyer.expect(Locator.tag("h1")).toHaveText("Park not found");
    yield* flyer.expect(Locator.text("Print flyer")).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide(TestLayer), Effect.runPromise);
});
