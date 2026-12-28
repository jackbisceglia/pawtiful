import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer } from "../lib/api/layer.js";
import { Routes } from "../routes/index.js";
import { griggsPark, locationResponse } from "./api.js";
import { fakeAuth } from "./auth.js";

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);
  vi.stubEnv("VITE_WEB_URL_BASE", "https://staging.pawtiful.fyi");
  vi.stubEnv("VITE_WEB_URL_PORT", undefined);
  vi.stubGlobal("fetch", (url: URL) => Promise.resolve(locationResponse(url, [griggsPark])));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const flyerOf = (id: LocationId) => {
  const route = Routes.Flyer({ params: { id } });

  return {
    page: Play.make(App, { route }),
    TestLayer: Layer.mergeAll(
      TestHost.layer(),
      TestHtmlHost.layer(),
      Router.memory({ routes: Routes, url: Routes.Flyer.href({ params: { id } }) }),
      ApiClientLayer,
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

    yield* flyer.expect(Locator.tag("h1")).toHaveText("Hope to see you at Griggs Park.");
    yield* flyer.expect(Locator.className("flyer__url")).toHaveText("staging.pawtiful.fyi/parks");
    yield* flyer.expect(Locator.attr("aria-label", "QR code for the Griggs Park schedule")).toExist();
    expect(print).not.toHaveBeenCalled();

    yield* flyer.click("Print flyer");
    expect(print).toHaveBeenCalledOnce();
  }).pipe(Effect.scoped, Effect.provide(TestLayer), Effect.runPromise);
});

it("has nothing to print for a Location that doesn’t exist", () => {
  const { page, TestLayer } = flyerOf(LocationId.make("missing-park"));

  return Effect.gen(function* () {
    const flyer = yield* page;

    yield* flyer.expect(Locator.tag("h1")).toHaveText("Page not found");
    yield* flyer.expect(Locator.text("Print flyer")).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide(TestLayer), Effect.runPromise);
});
