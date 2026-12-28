import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Deferred, Duration, Effect, Layer, Option } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import type { HtmlHead } from "effect/ui/html";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer } from "../lib/api/layer.js";
import type { User } from "../lib/auth/schema.js";
import { Routes } from "../routes/index.js";
import { griggsPark, locationResponse } from "./api.js";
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

it("lists Griggs Park from the public API and opens its stable URL while signed out", () => {
  const session = Deferred.makeUnsafe<Option.Option<User>>();
  const requests: Request[] = [];

  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => {
    requests.push(new Request(url, options));
    return Promise.resolve(locationResponse(url, [griggsPark]));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.attr("href", Routes.Location.href({ params: { id: griggsPark.id } }))).toExist();
    yield* page.expect(Locator.className("parks__address")).toHaveText("33 Griggs Road, Brookline, MA 02446");

    yield* page.expect(Locator.attr("href", "/dashboard")).toHaveCount(0);
    yield* page.expect(Locator.attr("href", "/auth/sign-in")).toHaveCount(0);
    yield* Deferred.succeed(session, Option.none());
    yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();

    expect(requests[0]?.credentials).toBe("include");
    expect(requests[0]?.method).toBe("GET");
    expect(requests[0]?.url).toBe("https://api.example.com/api/locations");

    const router = yield* Router.Router;
    yield* router.push(Routes.Location({ params: { id: griggsPark.id } }));
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    expect(requests[1]?.url).toBe(`https://api.example.com/api/locations/${griggsPark.id}`);

    yield* router.push(Routes.Locations());
    yield* page.expect(Locator.tag("h1")).toHaveText("Parks");
    yield* router.push(Routes.Location({ params: { id: griggsPark.id } }));
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    expect(requests).toHaveLength(2);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(), fakeAuth(() => Deferred.await(session))]),
    Effect.runPromise,
  );
});

it.each([
  [griggsPark.id, "Griggs Park"],
  [LocationId.make("missing-park"), "Page not found"],
] as const)("looks up %s while checking the session and uses the result once", (id, title) => {
  const session = Deferred.makeUnsafe<Option.Option<User>>();
  const request = vi.fn((url: URL) => Promise.resolve(locationResponse(url, [griggsPark])));
  vi.stubGlobal("fetch", request);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.tag("h1")).toHaveText(title);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0].pathname).toBe(`/api/locations/${id}`);
    yield* page.expect(Locator.attr("href", "/dashboard")).toHaveCount(0);
    yield* page.expect(Locator.attr("href", "/auth/sign-in")).toHaveCount(0);

    yield* Deferred.succeed(session, Option.none());
    yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();
    yield* page.expect(Locator.tag("h1")).toHaveText(title);
    expect(request).toHaveBeenCalledTimes(1);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(Routes.Location.href({ params: { id } })), fakeAuth(() => Deferred.await(session))]),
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
    const loader = Locator.className("session-loading");

    yield* page.expect(Locator.attr("role", "status")).toHaveText(label);
    yield* page.expect(loader).toExist();

    response.resolve(locationResponse(`https://api.example.com/api${url.replace("parks", "locations")}`, [griggsPark]));
    yield* page.expect(loader).toHaveCount(0);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(url), fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});

it("shows a not-found page inside the app once the API says a park is missing", () => {
  const id = LocationId.make("missing-park");
  const answer = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", (url: URL) =>
    url.pathname.endsWith(id) ? answer.promise : Promise.resolve(locationResponse(url, [griggsPark])),
  );

  return Effect.gen(function* () {
    const router = yield* Router.Router;
    const page = yield* Play.make(App, Router.props(Routes));
    const lost = Locator.text("Page not found");
    const nav = Locator.tag("header");

    yield* page.expect(Locator.text("Griggs Park")).toExist();
    yield* router.push(Routes.Location({ params: { id: griggsPark.id } }));
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    yield* router.push(Routes.Location({ params: { id } }));
    yield* page.expect(Locator.text("Loading park…")).toExist();
    yield* page.expect(nav).toExist();
    yield* page.expect(Locator.className("sky")).toExist();
    yield* page.expect(Locator.tag("h1")).toHaveCount(0);
    yield* page.expect(lost).toHaveCount(0);

    answer.resolve(locationResponse(`https://api.example.com/api/locations/${id}`, []));
    yield* page.expect(lost).toExist();
    yield* page.expect(Locator.tag("main")).toHaveCount(1);
    yield* page.expect(nav).toExist();
    expect(page.root.head().title).toBe("Page not found, Pawtiful");
    expect(page.root.head<HtmlHead.HtmlHead>().meta).toContainEqual(
      expect.objectContaining({ name: "robots", content: "noindex" }),
    );

    yield* router.push(Routes.Locations());
    yield* page.expect(lost).toHaveCount(0);
    expect(page.root.head<HtmlHead.HtmlHead>().meta).toHaveLength(0);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(), fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});

const unavailable = () => new Response(null, { status: 503 });

it.each([Routes.Locations.href(), Routes.Location.href({ params: { id: griggsPark.id } })])(
  "keeps Griggs Park visible on %s when a stale refetch fails",
  (url) => {
    const request = vi
      .fn((_: URL) => Promise.resolve(unavailable()))
      .mockImplementationOnce((url) => Promise.resolve(locationResponse(url, [griggsPark])));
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

it("stops showing a loaded park once the API says it’s gone", () => {
  const url = Routes.Location.href({ params: { id: griggsPark.id } });
  vi.stubGlobal(
    "fetch",
    vi
      .fn((url: URL) => Promise.resolve(locationResponse(url, [])))
      .mockImplementationOnce((url) => Promise.resolve(locationResponse(url, [griggsPark]))),
  );

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const park = Locator.text("Griggs Park");
    yield* page.expect(park).toExist();

    yield* TestHost.setVisible(false);
    yield* TestClock.adjust(Duration.minutes(2));
    yield* TestHost.setVisible(true);

    yield* page.expect(Locator.text("Page not found")).toExist();
    yield* page.expect(park).toHaveCount(0);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(url), TestClock.layer(), fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});

it.each([
  ["unavailable", "parks", Routes.Locations.href(), unavailable],
  ["malformed", "parks", Routes.Locations.href(), () => Response.json([{ id: "missing-fields" }])],
  ["unavailable", "park", Routes.Location.href({ params: { id: griggsPark.id } }), unavailable],
  ["malformed", "park", Routes.Location.href({ params: { id: griggsPark.id } }), () => Response.json({ id: "missing-fields" })],
  ["a 404 from something else", "park", Routes.Location.href({ params: { id: griggsPark.id } }), () => new Response("Not Found", { status: 404 })],
] as const)("shows an error when the first response is %s on the %s page", (_, subject, url, respond) => {
  vi.stubGlobal("fetch", () => Promise.resolve(respond()));

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page
      .expect(Locator.attr("role", "alert"))
      .toHaveText(`We couldn’t load the ${subject}. Please refresh the page.`);
    yield* page.expect(Locator.text("Page not found")).toHaveCount(0);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(url), fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});
