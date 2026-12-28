import { GriggsPark } from "@pawtiful/catalog";
import { Deferred, Effect, Layer, Option } from "effect";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer } from "../lib/api/layer.js";
import type { User } from "../lib/auth/schema.js";
import { LocationListQuery } from "../lib/locations/list.query.js";
import { Routes } from "../routes/index.js";
import { fakeAuth } from "./auth.js";

const LocationsTestLayer = Layer.mergeAll(
  TestHost.layer(),
  TestHtmlHost.layer(),
  Router.memory({ routes: Routes, url: "/parks" }),
  LocationListQuery.layer,
).pipe(Layer.provide(ApiClientLayer));

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("lists Griggs Park from the public API and opens its stable URL while signed out", () => {
  const griggs = {
    ...GriggsPark,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  };
  const session = Deferred.makeUnsafe<Option.Option<User>>();
  const requests: Request[] = [];

  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => {
    requests.push(new Request(url, options));
    return Promise.resolve(Response.json([griggs]));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, { route: Routes.Locations() });
    yield* page.expect(Locator.className("session-splash")).toExist();
    expect(requests).toHaveLength(0);

    yield* Deferred.succeed(session, Option.none());
    yield* page.expect(Locator.attr("href", "/parks/griggs-park1")).toExist();
    yield* page.expect(Locator.className("row__meta")).toHaveText("33 Griggs Road, Brookline, MA 02446");

    expect(requests[0]?.credentials).toBe("include");
    expect(requests[0]?.method).toBe("GET");
    expect(requests[0]?.url).toBe("https://api.example.com/api/locations");

    const router = yield* Router.Router;
    yield* router.push(Routes.Location({ params: { id: griggs.id } }));
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    expect(requests).toHaveLength(1);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer, fakeAuth(() => Deferred.await(session))]),
    Effect.runPromise,
  );
});

it.each([
  ["unavailable", () => new Response(null, { status: 503 })],
  ["malformed", () => Response.json([{ id: "missing-fields" }])],
] as const)("shows an error when the Location response is %s", (_, respond) => {
  vi.stubGlobal("fetch", () => Promise.resolve(respond()));

  return Effect.gen(function* () {
    const page = yield* Play.make(App, { route: Routes.Locations() });
    yield* page
      .expect(Locator.attr("role", "alert"))
      .toHaveText("We couldn’t load the parks. Please refresh the page.");
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer, fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});
