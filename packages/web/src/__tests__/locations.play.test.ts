import { Locations } from "@pawtiful/catalog/locations";
import { Array, Deferred, Duration, Effect, Layer, Option } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer } from "../lib/api/layer.js";
import type { User } from "../lib/auth/schema.js";
import { Routes } from "../routes/index.js";
import { fakeAuth } from "./auth.js";

const LocationsTestLayer = (url = Routes.Locations.href()) =>
  Layer.mergeAll(
    TestHost.layer(),
    TestHtmlHost.layer(),
    Router.memory({ routes: Routes, url }),
    ApiClientLayer,
  );

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const griggsPark = Option.getOrThrow(Array.head(Locations));

const griggs = {
  ...griggsPark,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

it("lists Griggs Park from the public API and opens its stable URL while signed out", () => {
  const session = Deferred.makeUnsafe<Option.Option<User>>();
  const requests: Request[] = [];

  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => {
    requests.push(new Request(url, options));
    return Promise.resolve(Response.json([griggs]));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.className("session-splash")).toExist();
    expect(requests).toHaveLength(0);

    yield* Deferred.succeed(session, Option.none());
    yield* page.expect(Locator.attr("href", Routes.Location.href({ params: { id: griggs.id } }))).toExist();
    yield* page.expect(Locator.className("parks__address")).toHaveText("33 Griggs Road, Brookline, MA 02446");

    expect(requests[0]?.credentials).toBe("include");
    expect(requests[0]?.method).toBe("GET");
    expect(requests[0]?.url).toBe("https://api.example.com/api/locations");

    const router = yield* Router.Router;
    yield* router.push(Routes.Location({ params: { id: griggs.id } }));
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    expect(requests).toHaveLength(1);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(), fakeAuth(() => Deferred.await(session))]),
    Effect.runPromise,
  );
});

it.each([
  ["Loading parks…", Routes.Locations.href()],
  ["Loading park…", Routes.Location.href({ params: { id: griggsPark.id } })],
] as const)("shows the paw loader with the label %s until the API responds", (label, url) => {
  const response = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", () => response.promise);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const status = Locator.attr("role", "status");

    yield* page.expect(status).toHaveText(label);
    yield* page.expect(Locator.className("session-loading")).toExist();

    response.resolve(Response.json([]));
    yield* page.expect(status).toHaveCount(0);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(url), fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});

const unavailable = () => new Response(null, { status: 503 });

it.each([Routes.Locations.href(), Routes.Location.href({ params: { id: griggs.id } })])(
  "keeps Griggs Park visible on %s when a stale refetch fails",
  (url) => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([griggs]))
      .mockResolvedValueOnce(unavailable());
    vi.stubGlobal("fetch", request);

    return Effect.gen(function* () {
      const page = yield* Play.make(App, Router.props(Routes));
      const park = Locator.text("Griggs Park");
      yield* page.expect(park).toExist();

      yield* TestHost.setVisible(false);
      yield* TestClock.adjust(Duration.minutes(2));
      yield* TestHost.setVisible(true);

      yield* page.expect(park).toExist();
      yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);
      expect(request).toHaveBeenCalledTimes(2);
    }).pipe(
      Effect.scoped,
      Effect.provide([LocationsTestLayer(url), TestClock.layer(), fakeAuth(() => Effect.succeedNone)]),
      Effect.runPromise,
    );
  },
);

it.each([
  ["unavailable", "parks", Routes.Locations.href(), unavailable],
  ["malformed", "parks", Routes.Locations.href(), () => Response.json([{ id: "missing-fields" }])],
  ["unavailable", "park", Routes.Location.href({ params: { id: griggs.id } }), unavailable],
] as const)("shows an error when the first response is %s on the %s page", (_, subject, url, respond) => {
  vi.stubGlobal("fetch", () => Promise.resolve(respond()));

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page
      .expect(Locator.attr("role", "alert"))
      .toHaveText(`We couldn’t load the ${subject}. Please refresh the page.`);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(url), fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});
