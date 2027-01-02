import { SessionUserHeader } from "@pawtiful/core/modules/api/contract/middleware/session";
import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Deferred, Duration, Effect, Layer, Match, Option, String as Str } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import type { HtmlHead } from "effect/ui/html";
import { HtmlPlay, TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { AuthUnavailable } from "../lib/auth/errors.js";
import { AuthLayer } from "../lib/auth/layer.js";
import type { User } from "../lib/auth/schema.js";
import { Routes } from "../routes/index.js";
import { griggsPark, locationResponse, robinId, samId } from "./api.js";
import { fakeAuth, fakeAuthChanges } from "./auth.js";
import { TestApiClientLayer, TestConfigLayer } from "./config.js";

const LocationsTestLayer = (url = Routes.Locations.href()) =>
  Layer.mergeAll(
    TestHost.layer(),
    TestHtmlHost.layer(),
    Router.memory({ routes: Routes, url }),
    TestApiClientLayer,
  );

/** Returns Location request paths excluding the park page’s independent reads of a day’s Visits. */
const parkLookups = (urls: readonly (string | URL)[]) =>
  Array.filter(Array.map(urls, (url) => new URL(url).pathname), (path) =>
    Str.startsWith(path, "/api/locations") && !Str.endsWith(path, "/events"),
  );

afterEach(() => {
  vi.unstubAllGlobals();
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
    yield* page.expect(Locator.className("parks__name")).toHaveText("Griggs Park");
    yield* page.expect(Locator.className("parks__address")).toHaveText("Brookline, MA");
    yield* page.expect(Locator.attr("aria-pressed")).toHaveCount(0);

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
    yield* page.expect(Locator.className("page__meta")).toHaveText("33 Griggs Road, Brookline, MA 02446");
    yield* page.expect(Locator.attr("aria-pressed")).toHaveCount(0);
    expect(requests[1]?.url).toBe(`https://api.example.com/api/locations/${griggsPark.id}`);

    yield* router.push(Routes.Locations());
    yield* page.expect(Locator.tag("h1")).toHaveText("Parks");
    yield* router.push(Routes.Location({ params: { id: griggsPark.id } }));
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    expect(parkLookups(Array.map(requests, ({ url }) => url))).toHaveLength(2);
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
  const lookups = () => parkLookups(Array.map(request.mock.calls, ([url]) => url));
  vi.stubGlobal("fetch", request);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.tag("h1")).toHaveText(title);
    expect(lookups()).toEqual([`/api/locations/${id}`]);
    yield* page.expect(Locator.attr("href", "/dashboard")).toHaveCount(0);
    yield* page.expect(Locator.attr("href", "/auth/sign-in")).toHaveCount(0);

    yield* Deferred.succeed(session, Option.none());
    yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();
    yield* page.expect(Locator.tag("h1")).toHaveText(title);
    expect(lookups()).toHaveLength(1);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(Routes.Location.href({ params: { id } })), fakeAuth(() => Deferred.await(session))]),
    Effect.runPromise,
  );
});

it("browses the park's local days before the Location loads and keeps the selected day", () => {
  const response = Promise.withResolvers<Response>();
  const path = `/api/locations/${griggsPark.id}`;
  const url = Routes.Location.href({ params: { id: griggsPark.id } });
  const label = Locator.className("day-bar__label");
  vi.stubGlobal("fetch", (url: URL) =>
    url.pathname === path ? response.promise : Promise.resolve(locationResponse(url, [griggsPark])),
  );

  return Effect.gen(function* () {
    // Already January 1 in UTC, still December 31 at the park.
    yield* TestClock.setTime(Date.parse("2027-01-01T02:00:00Z"));
    const page = yield* Play.make(App, Router.props(Routes));
    const router = yield* Router.Router;
    yield* page.expect(label).toHaveText("Today Thursday, Dec 31");
    yield* page.click(Locator.attr("aria-label", "Previous day"));
    yield* page.expect(label).toHaveText("Yesterday Wednesday, Dec 30");
    yield* page.click(Locator.attr("aria-label", "Next day"));
    expect(router.location().url).toBe(url);
    yield* page.click(Locator.attr("aria-label", "Next day"));
    yield* page.expect(label).toHaveText("Tomorrow Friday, Jan 1");
    expect(router.location().url).toBe(`${url}?day=2027-01-01`);
    yield* page.expect(Locator.text("Loading park…")).toExist();

    response.resolve(locationResponse(`https://api.example.com${path}`, [griggsPark]));
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    yield* page.expect(label).toHaveText("Tomorrow Friday, Jan 1");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(url), TestClock.layer(), fakeAuth(() => Effect.succeedNone)]), Effect.runPromise);
});

it("announces the park list while the API responds", () => {
  const url = Routes.Locations.href();
  const response = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", () => response.promise);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const loader = Locator.className("skeleton--card");

    yield* page.expect(loader).toHaveAttribute("role", "status");
    yield* page.expect(loader).toHaveText("Loading parks…");

    response.resolve(locationResponse("https://api.example.com/api/locations", [griggsPark]));
    yield* page.expect(loader).toHaveCount(0);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(url), fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});

it("keeps park search focused and filters the first response using text entered while loading", () => {
  const response = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", () => response.promise);

  return Effect.gen(function* () {
    const page = yield* HtmlPlay.make(App, Router.props(Routes));
    const search = Locator.attr("id", "parks-search");
    const count = Locator.className("parks__count");

    yield* page.focus(search);
    yield* page.type(search, "Corey");
    yield* page.expect(skeleton).toExist();
    yield* page.expect(count).toHaveCount(0);
    yield* page.expect(Locator.text("Clear search")).toHaveCount(0);

    const coreyHill = { ...griggsPark, id: LocationId.make("corey-hill01"), title: "Corey Hill", address: "Summit Avenue" };
    response.resolve(locationResponse("https://api.example.com/api/locations", [griggsPark, coreyHill]));
    yield* page.expect(count).toHaveText("1 park");
    yield* page.expect(count).toHaveAttribute("role", "status");
    yield* page.expect(Locator.className("parks__name")).toHaveText("Corey Hill");
    yield* page.expect(search).toHaveValue("Corey");
    yield* page.expect(search).toBeFocused();
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(), fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});

it.each([
  ["an empty list", [], "There are no parks yet."],
  ["a list with no matches", [griggsPark], "No parks match “Corey”."],
] as const)("searching %s shows the appropriate message without a count", (_, locations, message) => {
  vi.stubGlobal("fetch", (url: URL) => Promise.resolve(locationResponse(url, locations)));

  return Effect.gen(function* () {
    const page = yield* HtmlPlay.make(App, Router.props(Routes));

    yield* page.type(Locator.attr("id", "parks-search"), "Corey");
    yield* page.expect(Locator.className("parks__count")).toHaveCount(0);
    yield* page.expect(Locator.text(message)).toExist();
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(), fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});

it("shows a not-found page inside the app once the API says a park is missing", () => {
  const id = LocationId.make("missing-park");
  const answer = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", (url: URL) =>
    Str.endsWith(url.pathname, id) ? answer.promise : Promise.resolve(locationResponse(url, [griggsPark])),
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
    const answered = new Set<string>();
    const refetched: string[] = [];
    vi.stubGlobal("fetch", ({ pathname, href }: URL) => {
      if (!answered.has(pathname)) {
        answered.add(pathname);
        return Promise.resolve(locationResponse(href, [griggsPark]));
      }
      refetched.push(pathname);
      return Promise.resolve(unavailable());
    });

    return Effect.gen(function* () {
      const page = yield* Play.make(App, Router.props(Routes));
      const park = Locator.text("Griggs Park");
      yield* page.expect(park).toExist();

      yield* TestHost.setVisible(false);
      yield* TestClock.adjust(Duration.minutes(2));
      yield* TestHost.setVisible(true);

      yield* page.expect(park).toExist();
      yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);
      expect(refetched).toEqual(expect.arrayContaining([...answered]));
    }).pipe(
      Effect.scoped,
      Effect.provide([LocationsTestLayer(url), TestClock.layer(), fakeAuth(() => Effect.succeedNone)]),
      Effect.runPromise,
    );
  },
);

it("stops showing a loaded park once the API says it’s gone", () => {
  const url = Routes.Location.href({ params: { id: griggsPark.id } });
  let locations = [griggsPark];
  vi.stubGlobal("fetch", (url: URL) => Promise.resolve(locationResponse(url, locations)));

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const park = Locator.text("Griggs Park");
    yield* page.expect(park).toExist();

    locations = [];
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
  ["missing the viewer’s User ID", "park", Routes.Location.href({ params: { id: griggsPark.id } }), () =>
    Response.json({ ...griggsPark, viewer: { saved: true } })],
  ["missing the viewer’s saved status", "parks", Routes.Locations.href(), () =>
    Response.json([{ ...griggsPark, viewer: { userId: robinId } }])],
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

const SignedInLayer = fakeAuth((action) =>
  Match.value(action).pipe(
    Match.tag("SignOut", () => Effect.succeedNone),
    Match.tag("GetSession", "SignIn", "SignUp", () => Effect.succeedSome({ id: robinId, name: "Robin", email: "robin@example.com" })),
    Match.exhaustive,
  ),
);
const star = Locator.attr("aria-label", "Griggs Park in My Parks");
const savedPath = "/api/locations/saved";
const park = Routes.Location({ params: { id: griggsPark.id } });
const schedule = Routes.Location.href({ params: { id: griggsPark.id } });
const marker = Locator.attr("data-icon", "star");

const alert = Locator.attr("role", "alert");
const skeleton = Locator.className("skeleton--card");
const noContent = () => new Response(null, { status: 204 });
const connectionLost = (): never => {
  throw new TypeError("Connection lost");
};

it.each([
  { url: Routes.Locations.href(), pending: true },
  { url: Routes.Dashboard.href(), pending: false },
])("prefetches the park and local schedule on intent from $url and reuses both", ({ url, pending }) => {
  const detail = `/api/locations/${griggsPark.id}`;
  const response = Promise.withResolvers<Response>();
  const visits = Promise.withResolvers<Response>();
  const requests: URL[] = [];
  const events = `${detail}/events`;
  vi.stubGlobal("fetch", (url: URL) => {
    requests.push(url);
    if (url.pathname === detail) return response.promise;
    if (url.pathname === events && pending) return visits.promise;
    return Promise.resolve(locationResponse(url, [griggsPark], [griggsPark]));
  });

  return Effect.gen(function* () {
    // Still March 8 in Brookline, the 23-hour day when daylight saving starts.
    yield* TestClock.setTime(Date.parse("2026-03-09T02:00:00Z"));
    const page = yield* Play.make(App, Router.props(Routes));
    const router = yield* Router.Router;
    const link = Locator.attr("href", schedule);
    yield* page.expect(link).toExist();
    const parkRequests = () => Array.map(requests, ({ pathname }) => pathname)
      .filter((path) => path === detail || path === events)
      .sort();
    expect(parkRequests()).toEqual([]);

    yield* router.intent(schedule);
    yield* TestHost.settle;
    expect(router.location().url).toBe(url);
    expect(parkRequests()).toEqual([detail, events]);
    expect(requests.find(({ pathname }) => pathname === events)?.search).toBe("");

    yield* router.push(park);
    yield* page.expect(Locator.text("Loading park…")).toExist();
    yield* page.expect(Locator.className("slot__time")).toHaveCount(46);
    yield* page.expect(Locator.attr("data-slot", "120")).toHaveCount(0);
    yield* page.expect(Locator.attr("aria-label", "Join, 11:30 pm")).toHaveAttribute("disabled", "");
    response.resolve(locationResponse(new URL(detail, "https://api.example.com"), [griggsPark], [griggsPark]));
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    if (pending) {
      yield* page.expect(Locator.attr("aria-label", "Loading visits…")).toExist();
      yield* page.expect(Locator.className("slot__time")).toHaveCount(46);
      yield* page.expect(Locator.attr("data-slot", "120")).toHaveCount(0);
      yield* page.expect(Locator.className("now-line")).toExist();
      yield* page.expect(Locator.className("slot__tile")).toHaveCount(92);
      yield* page.expect(Locator.attr("aria-label", "Join, 11:30 pm")).toHaveAttribute("disabled", "");
      yield* page.expect(Locator.attr("aria-label", "Join, 1:30 am")).toHaveCount(0);
      yield* page.expect(Locator.className("slot__count")).toHaveCount(0);
      visits.resolve(Response.json([]));
      yield* page.expect(Locator.attr("aria-label", "Loading visits…")).toHaveCount(0);
      yield* page.expect(Locator.className("slot__tile")).toHaveCount(0);
    }
    yield* page.expect(Locator.attr("aria-label", "Join, 11:30 pm")).toHaveAttribute("disabled", false);
    yield* page.expect(Locator.className("slot")).toHaveCount(46);
    expect(parkRequests()).toEqual([detail, events]);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(url), TestClock.layer(), SignedInLayer]), Effect.runPromise);
});

it("prefetches an explicit day while signed out without fetching My Parks", () => {
  const requests: URL[] = [];
  vi.stubGlobal("fetch", (url: URL) => {
    requests.push(url);
    return Promise.resolve(locationResponse(url, [griggsPark]));
  });

  return Effect.gen(function* () {
    yield* TestClock.setTime(Date.parse("2026-03-09T02:00:00Z"));
    const page = yield* Play.make(App, Router.props(Routes));
    const router = yield* Router.Router;
    yield* page.expect(Locator.attr("href", schedule)).toExist();

    yield* router.intent(`${schedule}?day=2026-11-01`);
    yield* TestHost.settle;
    const events = requests.filter(({ pathname }) => pathname.endsWith("/events"));
    expect(events).toHaveLength(1);
    expect(events[0]?.search).toBe("?day=2026-11-01");
    expect(requests.some(({ pathname }) => pathname === savedPath)).toBe(false);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(), TestClock.layer(), fakeAuth(() => Effect.succeedNone)]),
    Effect.runPromise,
  );
});

type Answer = "commit" | "fail" | "lose the response" | "lose the request";

/** An API whose writes wait for `answer`, so a test decides when and how each one ends. */
const savedApi = (initial: readonly (typeof griggsPark)[] = [], locations: readonly (typeof griggsPark)[] = [griggsPark]) => {
  const writes: string[] = [];
  const waiting: ((answer: Answer) => void)[] = [];
  const api = { viewerId: robinId, saved: initial, offline: false, writes };

  vi.stubGlobal("fetch", async (url: URL, options: RequestInit) => {
    if (api.offline) throw new TypeError("Offline");

    if (options.method === "GET") return locationResponse(url, locations, api.saved, api.viewerId);

    const id = String(Str.split(url.pathname, "/")[3]);
    writes.push(`${String(options.method)} ${id}`);

    const commit = (respond: () => Response) => {
      const others = Array.filter(api.saved, (location) => location.id !== id);
      api.saved = options.method === "PUT"
        ? Array.appendAll(others, Array.filter(locations, (location) => location.id === id))
        : others;

      return respond();
    };

    const answer = await new Promise<Answer>((resolve) => waiting.push(resolve));
    return Match.value(answer).pipe(
      Match.when("fail", unavailable),
      Match.when("lose the request", connectionLost),
      Match.when("lose the response", () => commit(connectionLost)),
      Match.when("commit", () => commit(noContent)),
      Match.exhaustive,
    );
  });

  return Object.assign(api, {
    answer: Effect.fnUntraced(function* (answer: Answer) {
      waiting.shift()?.(answer);
      yield* TestHost.settle;
    }),
  });
};

const robin: User = { id: robinId, name: "Robin", email: "robin@example.com" };

it.each([
  ["directory", Routes.Locations.href(), marker],
  ["schedule", schedule, Locator.attr("aria-pressed", "true")],
] as const)("loads the %s and its star in one request while the session is pending", (_, url, saved) => {
  const session = Deferred.makeUnsafe<Option.Option<User>>();
  const request = vi.fn((url: URL) => Promise.resolve(locationResponse(url, [griggsPark], [griggsPark])));
  vi.stubGlobal("fetch", request);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.text("Griggs Park")).toExist();
    expect(Array.map(request.mock.calls, ([url]) => url.pathname)).not.toContain(savedPath);
    yield* page.expect(Locator.className("account--pending")).toExist();
    yield* page.expect(saved).toExist();

    yield* Deferred.succeed(session, Option.some(robin));
    yield* page.expect(saved).toExist();
    yield* page.expect(Locator.className("account--pending")).toHaveCount(0);
    expect(parkLookups(Array.map(request.mock.calls, ([url]) => url))).toHaveLength(1);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(url), fakeAuth(() => Deferred.await(session))]),
    Effect.runPromise,
  );
});

it("shows the dashboard while saved parks load", () => {
  const response = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", () => response.promise);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.text("Loading saved parks…")).toExist();
    yield* page.expect(Locator.text("Hey, Robin")).toExist();
    yield* page.expect(Locator.text("Upcoming")).toExist();
    yield* page.expect(Locator.text("My Parks")).toExist();

    response.resolve(Response.json([griggsPark]));
    yield* page.expect(Locator.attr("href", schedule)).toExist();
    yield* page.expect(Locator.text("Loading saved parks…")).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(Routes.Dashboard.href()), SignedInLayer]), Effect.runPromise);
});

it("skips saved parks on Profile", () => {
  const request = vi.fn((url: URL) => Promise.resolve(locationResponse(url, [griggsPark])));
  vi.stubGlobal("fetch", request);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.attr("aria-label", "Robin, profile menu")).toExist();
    expect(Array.map(request.mock.calls, ([url]) => url.pathname)).not.toContain(savedPath);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(Routes.Profile.href()), SignedInLayer]), Effect.runPromise);
});

it.each([Routes.Locations.href(), schedule])("ignores another User’s saved status on %s", (url) => {
  vi.stubGlobal("fetch", (url: URL) => Promise.resolve(locationResponse(url, [griggsPark], [griggsPark], samId)));

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.text("Griggs Park")).toExist();
    yield* page.expect(marker).toHaveCount(0);
    yield* page.expect(star).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(url), SignedInLayer]), Effect.runPromise);
});

it.each([
  ["saves", "PUT", false],
  ["removes", "DELETE", true],
] as const)("%s a park on tap, and every loaded page catches up once the save finishes", (_, method, before) => {
  const api = savedApi(before ? [griggsPark] : []);
  const after = !before;

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const router = yield* Router.Router;

    yield* page.expect(star).toHaveAttribute("aria-pressed", String(before));
    yield* router.push(Routes.Locations());
    yield* page.expect(marker).toHaveCount(before ? 1 : 0);
    yield* router.push(Routes.Dashboard());
    yield* page.expect(Locator.text("My Parks")).toExist();
    yield* router.push(park);

    yield* page.click(star);
    yield* page.expect(star).toHaveAttribute("aria-pressed", String(after));
    yield* page.expect(Locator.attr("aria-busy")).toHaveCount(0);

    yield* api.answer("commit");
    yield* page.expect(star).toHaveAttribute("aria-pressed", String(after));
    yield* router.push(Routes.Locations());
    yield* page.expect(marker).toHaveCount(after ? 1 : 0);
    yield* router.push(Routes.Dashboard());
    yield* page.expect(Locator.attr("href", schedule)).toHaveCount(after ? 1 : 0);
    yield* page.expect(skeleton).toHaveCount(0);
    yield* page.expect(alert).toHaveCount(0);
    expect(api.writes).toEqual([`${method} ${griggsPark.id}`]);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it.each([
  ["save", "before", "commit"],
  ["save", "after", "commit"],
  ["remove", "before", "commit"],
  ["remove", "after", "commit"],
  ["save", "before", "fail"],
  ["remove", "before", "fail"],
  ["save", "before", "lose the response"],
  ["remove", "before", "lose the response"],
] as const)("updates cached My Parks on %s when Home opens %s the write finishes (%s)", (verb, timing, answer) => {
  const saving = verb === "save";
  const api = savedApi(saving ? [] : [griggsPark]);
  const card = Locator.attr("href", schedule);
  const empty = Locator.text("Star a park to save it here.");
  const refresh = Promise.withResolvers<Response>();
  const listSaved = vi.fn(() => refresh.promise);
  const request = globalThis.fetch;

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const router = yield* Router.Router;
    yield* page.expect(saving ? empty : card).toExist();
    yield* router.push(park);
    vi.stubGlobal("fetch", (url: URL, options: RequestInit) =>
      url.pathname === savedPath ? listSaved() : request(url, options),
    );

    yield* page.click(star);
    if (timing === "after") yield* api.answer(answer);
    yield* router.push(Routes.Dashboard());
    yield* page.expect(saving ? card : empty).toExist();
    yield* page.expect(skeleton).toHaveCount(0);

    if (timing === "before") {
      expect(listSaved).not.toHaveBeenCalled();
      yield* api.answer(answer);
    }
    const failed = answer !== "commit";
    const saved = failed ? !saving : saving;
    yield* page.expect(saved ? card : empty).toExist();
    yield* page.expect(alert).toHaveCount(failed ? 1 : 0);
    expect(listSaved).toHaveBeenCalledTimes(1);

    const east = { ...griggsPark, id: LocationId.make("saved-east01"), title: "East Park" };
    refresh.resolve(Response.json([east, ...api.saved]));
    yield* page.expect(Locator.text("East Park")).toExist();
    yield* page.expect(card).toHaveCount(api.saved.length);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(Routes.Dashboard.href()), SignedInLayer]), Effect.runPromise);
});

const refetchSaved = Effect.gen(function* () {
  yield* TestHost.setVisible(false);
  yield* TestHost.setVisible(true);
});

it("ends on the last of several quick taps and sends them in order", () => {
  const api = savedApi();

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));

    for (const pressed of ["true", "false", "true"]) {
      yield* page.click(star);
      yield* page.expect(star).toHaveAttribute("aria-pressed", pressed);
    }
    expect(api.writes).toEqual([`PUT ${griggsPark.id}`]);

    yield* api.answer("commit");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* api.answer("commit");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* api.answer("commit");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* page.expect(alert).toHaveCount(0);
    expect(api.writes).toEqual([`PUT ${griggsPark.id}`, `DELETE ${griggsPark.id}`, `PUT ${griggsPark.id}`]);
    expect(api.saved).toHaveLength(1);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it("rolls back the last of several quick taps when it fails", () => {
  const api = savedApi();

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.click(star);
    yield* page.click(star);
    yield* page.click(star);

    yield* api.answer("fail");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");

    yield* api.answer("commit");
    yield* api.answer("fail");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* page.expect(alert).toHaveText("We couldn’t save Griggs Park. Please try again.");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it("keeps the tapped state when an older Location arrives before the save finishes", () => {
  const api = savedApi();

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");

    const older = Promise.withResolvers<Response>();
    const answer = globalThis.fetch;
    vi.stubGlobal("fetch", (url: URL, options: RequestInit) =>
      Str.endsWith(url.pathname, griggsPark.id) ? older.promise.then((response) => response.clone()) : answer(url, options),
    );
    yield* TestHost.setVisible(false);
    yield* TestClock.adjust(Duration.minutes(2));
    yield* TestHost.setVisible(true);
    yield* page.click(star);
    vi.stubGlobal("fetch", answer);

    older.resolve(locationResponse(`https://api.example.com/api/locations/${griggsPark.id}`, [griggsPark], []));
    yield* TestHost.settle;
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");

    yield* api.answer("commit");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), TestClock.layer(), SignedInLayer]), Effect.runPromise);
});

it.each([
  ["save", false],
  ["remove", true],
] as const)("rolls back a failed %s, says so and lets the User tap again", (verb, before) => {
  const api = savedApi(before ? [griggsPark] : []);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.click(star);
    yield* api.answer("fail");
    yield* page.expect(star).toHaveAttribute("aria-pressed", String(before));
    yield* page.expect(alert).toHaveText(`We couldn’t ${verb} Griggs Park. Please try again.`);

    yield* page.click(star);
    yield* page.expect(star).toHaveAttribute("aria-pressed", String(!before));
    yield* page.expect(alert).toHaveCount(0);
    yield* api.answer("commit");
    yield* page.expect(star).toHaveAttribute("aria-pressed", String(!before));
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it.each([
  ["directory", Routes.Locations, marker],
  ["Dashboard", Routes.Dashboard, Locator.attr("href", schedule)],
] as const)("catches up on a %s first opened mid-save once the save finishes", (_, route, saved) => {
  const api = savedApi();

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const router = yield* Router.Router;
    yield* page.click(star);
    yield* router.push(route());
    yield* TestHost.settle;
    yield* page.expect(saved).toHaveCount(0);
    yield* api.answer("commit");
    yield* page.expect(saved).toExist();
    yield* page.expect(alert).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it("shows the saved star after a save whose response was lost", () => {
  const api = savedApi();

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.click(star);
    yield* api.answer("lose the response");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* page.expect(alert).toHaveText("We couldn’t save Griggs Park. Please try again.");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it("rolls back a save that never reached the API", () => {
  const api = savedApi();

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.click(star);
    yield* api.answer("lose the request");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* page.expect(alert).toHaveText("We couldn’t save Griggs Park. Please try again.");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it("keeps the star usable when both the save and the refetch fail", () => {
  const api = savedApi();

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    api.offline = true;
    yield* page.click(star);
    yield* TestHost.settle;
    yield* page.expect(alert).toHaveText("We couldn’t save Griggs Park. Please try again.");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");

    api.offline = false;
    yield* page.click(star);
    yield* api.answer("commit");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* page.expect(alert).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it("keeps stars working when the Dashboard’s My Parks endpoint fails", () => {
  vi.stubGlobal("fetch", (url: URL) =>
    Promise.resolve(url.pathname === savedPath ? unavailable() : locationResponse(url, [griggsPark], [griggsPark])),
  );
  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(marker).toExist();
    const router = yield* Router.Router;
    yield* router.push(park);
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* router.push(Routes.Dashboard());
    yield* page.expect(alert).toHaveText("We couldn’t load My Parks.");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(), SignedInLayer]), Effect.runPromise);
});

it("keeps My Parks on Home when a refresh fails, and hides it once the session has expired", () => {
  let answer = () => Response.json([griggsPark]);
  vi.stubGlobal("fetch", (url: URL) => Promise.resolve(url.pathname === "/api/visits" ? Response.json([]) : answer()));

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const saved = Locator.attr("href", schedule);
    yield* page.expect(saved).toExist();

    answer = unavailable;
    yield* refetchSaved;
    yield* page.expect(saved).toExist();
    yield* page.expect(alert).toHaveText("We couldn’t load My Parks.");

    answer = () => Response.json([griggsPark]);
    yield* page.click(Locator.text("Try again"));
    yield* page.expect(saved).toExist();
    yield* page.expect(alert).toHaveCount(0);

    answer = () => Response.json({ _tag: "Unauthorized" }, { status: 401 });
    yield* refetchSaved;
    yield* page.expect(alert).toHaveText("Sign in again to see My Parks.");
    yield* page.expect(saved).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(Routes.Dashboard.href()), SignedInLayer]), Effect.runPromise);
});

it("reports a save that fails after the User has left the park, until they move on", () => {
  const api = savedApi();

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const router = yield* Router.Router;
    yield* page.click(star);
    yield* router.push(Routes.Dashboard());
    yield* page.expect(Locator.text("My Parks")).toExist();

    yield* api.answer("fail");
    yield* page.expect(Locator.attr("href", schedule)).toHaveCount(0);
    yield* page.expect(alert).toHaveText("We couldn’t save Griggs Park. Please try again.");

    yield* router.push(park);
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* page.expect(alert).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it("keeps changes to different parks independent when one fails", () => {
  const east = { ...griggsPark, id: LocationId.make("saved-east01"), title: "East Park" };
  const other = Locator.attr("aria-label", "East Park in My Parks");
  const api = savedApi([], [griggsPark, east]);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const router = yield* Router.Router;
    yield* page.click(star);
    yield* router.push(Routes.Location({ params: { id: east.id } }));
    yield* page.click(other);
    expect(api.writes).toEqual([`PUT ${griggsPark.id}`, `PUT ${east.id}`]);

    yield* api.answer("fail");
    yield* page.expect(other).toHaveAttribute("aria-pressed", "true");
    yield* page.expect(alert).toHaveText("We couldn’t save Griggs Park. Please try again.");

    yield* api.answer("commit");
    yield* router.push(Routes.Dashboard());
    yield* page.expect(Locator.text("East Park")).toExist();
    yield* page.expect(Locator.text("Griggs Park")).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it("clears a failed change on sign-out without leaving the schedule", () => {
  const api = savedApi([griggsPark]);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.click(star);
    yield* api.answer("fail");
    yield* page.expect(alert).toExist();

    yield* page.fire(Locator.attr("aria-label", "Robin, profile menu"), "click", { pointerType: "touch" });
    yield* page.click(Locator.attr("data-menu-item", "signOut"));
    yield* page.expect(Locator.text("Griggs Park")).toExist();
    yield* page.expect(star).toHaveCount(0);
    yield* page.expect(alert).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it("drops one User's unsent changes when another User takes over the session", () => {
  const api = savedApi();
  let user: User = { id: robinId, name: "Robin", email: "robin@example.com" };
  const AuthLayer = fakeAuth(() => Effect.sync(() => Option.some(user)));

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* TestHost.setVisible(false);
    yield* TestClock.adjust(Duration.minutes(2));
    yield* page.click(star);
    yield* page.click(star);
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");

    user = { id: samId, name: "Sam", email: "sam@example.com" };
    api.viewerId = samId;
    api.saved = [griggsPark];
    yield* TestHost.setVisible(true);
    yield* page.expect(Locator.attr("aria-label", "Sam, profile menu")).toExist();
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");

    yield* api.answer("fail");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* page.expect(alert).toHaveCount(0);
    expect(api.writes).toEqual([`PUT ${griggsPark.id}`]);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(schedule), TestClock.layer(), AuthLayer]),
    Effect.runPromise,
  );
});

it("switches Users within a minute on tab return and drops queued taps from the previous User", () => {
  const api = savedApi();
  let user: User = robin;
  const AuthLayer = fakeAuth(() => Effect.sync(() => Option.some(user)));

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* TestHost.setVisible(false);
    yield* TestClock.adjust(Duration.seconds(5));
    yield* page.click(star);
    yield* page.click(star);

    user = { id: samId, name: "Sam", email: "sam@example.com" };
    api.viewerId = samId;
    api.saved = [griggsPark];
    yield* TestHost.setVisible(true);
    yield* page.expect(Locator.attr("aria-label", "Sam, profile menu")).toExist();
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");

    yield* api.answer("fail");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* page.expect(alert).toHaveCount(0);
    expect(api.writes).toEqual([`PUT ${griggsPark.id}`]);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(schedule), TestClock.layer(), AuthLayer]),
    Effect.runPromise,
  );
});

it("rechecks the session on a saved read 401 and leaves Home", () => {
  let signedOut = false;
  const auth = fakeAuth(() => (signedOut ? Effect.succeedNone : Effect.succeedSome(robin)));
  vi.stubGlobal("fetch", (url: URL, options?: RequestInit) => {
    if (url.pathname !== savedPath) return Promise.resolve(Response.json([]));
    expect(new Headers(options?.headers).get(SessionUserHeader)).toBe(robinId);

    signedOut = true;
    return Promise.resolve(Response.json({ _tag: "Unauthorized" }, { status: 401 }));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();
    yield* page.expect(Locator.text("My Parks")).toHaveCount(0);
    expect((yield* Router.Router).location().url).toBe("/");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(Routes.Dashboard.href()), auth]), Effect.runPromise);
});

it("rechecks the session on a save 401 and keeps the schedule open", () => {
  let signedOut = false;
  const auth = fakeAuth(() => (signedOut ? Effect.succeedNone : Effect.succeedSome(robin)));
  vi.stubGlobal("fetch", (url: URL, options?: RequestInit) => {
    if (options?.method === undefined || options.method === "GET") {
      return Promise.resolve(locationResponse(url, [griggsPark], []));
    }
    expect(new Headers(options.headers).get(SessionUserHeader)).toBe(robinId);
    signedOut = true;
    return Promise.resolve(Response.json({ _tag: "Unauthorized" }, { status: 401 }));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.click(star);
    yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();
    yield* page.expect(star).toHaveCount(0);
    yield* page.expect(Locator.text("Griggs Park")).toExist();
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), auth]), Effect.runPromise);
});

it("rejects a stale-tab write when another tab already switched the cookie and switches to the new User", () => {
  const sam: User = { id: samId, name: "Sam", email: "sam@example.com" };
  let activeCookieUser = robinId;
  const savedByUser = new Map<string, typeof griggsPark[]>([
    [robinId, []],
    [samId, [griggsPark]],
  ]);
  const auth = fakeAuth(() => Effect.succeedSome(activeCookieUser === robinId ? robin : sam));

  vi.stubGlobal("fetch", (url: URL, options?: RequestInit) => {
    const method = options?.method ?? "GET";
    if (method === "GET") {
      return Promise.resolve(locationResponse(url, [griggsPark], savedByUser.get(activeCookieUser) ?? [], activeCookieUser));
    }

    const expected = new Headers(options?.headers).get(SessionUserHeader);
    if (expected !== activeCookieUser) {
      return Promise.resolve(Response.json({ _tag: "Unauthorized" }, { status: 401 }));
    }

    savedByUser.set(activeCookieUser, method === "PUT" ? [griggsPark] : []);
    return Promise.resolve(new Response(null, { status: 204 }));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");

    // Another tab switches the browser cookie before this tab notices.
    activeCookieUser = samId;
    yield* page.click(star);

    yield* page.expect(Locator.attr("aria-label", "Sam, profile menu")).toExist();
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    expect(savedByUser.get(samId)).toEqual([griggsPark]);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), auth]), Effect.runPromise);
});

it("drops a pending saved list on cross-tab change and waits for the new User before reading", () => {
  const first = Promise.withResolvers<Response>();
  const session = Deferred.makeUnsafe<Option.Option<User>>();
  const changes = fakeAuthChanges();
  const reads: string[] = [];
  let checking = false;
  const auth = fakeAuth(() => (checking ? Deferred.await(session) : Effect.succeedSome(robin)));

  vi.stubGlobal("fetch", (url: URL, options?: RequestInit) => {
    if (url.pathname !== savedPath) return Promise.resolve(Response.json([]));

    const userId = new Headers(options?.headers).get(SessionUserHeader);
    reads.push(String(userId));
    return userId === robinId ? first.promise : Promise.resolve(Response.json([]));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.text("Loading saved parks…")).toExist();

    checking = true;
    changes.notify();
    yield* TestHost.settle;
    first.resolve(Response.json([griggsPark]));
    yield* TestHost.settle;
    yield* page.expect(Locator.attr("href", schedule)).toHaveCount(0);
    yield* page.expect(Locator.text("Hey, Robin")).toHaveCount(0);
    expect(reads).toEqual([robinId]);

    yield* Deferred.succeed(session, Option.some({ ...robin, id: samId, name: "Sam" }));
    yield* page.expect(Locator.text("Hey, Sam")).toExist();
    yield* page.expect(Locator.attr("href", schedule)).toHaveCount(0);
    expect(reads).toEqual([robinId, samId]);
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(Routes.Dashboard.href()), auth, changes.layer]),
    Effect.runPromise,
  );
});

it("rechecks a visible tab on cross-tab notification, hides stale controls, and ignores an older session response", () => {
  const api = savedApi([griggsPark]);
  const older = Deferred.makeUnsafe<Option.Option<User>>();
  const changes = fakeAuthChanges();
  let session: Effect.Effect<Option.Option<User>> = Effect.succeedSome(robin);
  const auth = fakeAuth(() => session);

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");

    session = Deferred.await(older);
    changes.notify();
    yield* TestHost.settle;
    yield* page.expect(star).toHaveCount(0);
    yield* page.expect(Locator.attr("aria-label", "Robin, profile menu")).toHaveCount(0);
    yield* page.expect(Locator.text("Griggs Park")).toExist();

    api.viewerId = samId;
    api.saved = [];
    session = Effect.succeedSome({ ...robin, id: samId, name: "Sam" });
    changes.notify();
    yield* TestHost.settle;
    yield* Deferred.succeed(older, Option.some(robin));
    yield* TestHost.settle;

    yield* page.expect(Locator.attr("aria-label", "Sam, profile menu")).toExist();
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(schedule), auth, changes.layer]),
    Effect.runPromise,
  );
});

it("fails closed on private data after a cross-tab change fails while keeping public parks usable", () => {
  const api = savedApi([griggsPark]);
  const changes = fakeAuthChanges();
  let failCheck = false;
  const auth = fakeAuth(() =>
    failCheck ? Effect.fail(new AuthUnavailable({ cause: "offline" })) : Effect.succeedSome(robin),
  );

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");

    failCheck = true;
    changes.notify();
    yield* page.expect(Locator.text("Retry session")).toExist();
    yield* page.expect(star).toHaveCount(0);
    yield* page.expect(Locator.attr("aria-label", "Robin, profile menu")).toHaveCount(0);
    yield* page.expect(Locator.text("Griggs Park")).toExist();

    failCheck = false;
    api.viewerId = samId;
    api.saved = [];
    yield* page.click(Locator.text("Retry session"));
    yield* page.expect(Locator.attr("aria-label", "Robin, profile menu")).toExist();
  }).pipe(
    Effect.scoped,
    Effect.provide([LocationsTestLayer(schedule), auth, changes.layer]),
    Effect.runPromise,
  );
});

it("fails closed on private data when a 401 recheck fails while keeping public parks usable", () => {
  let failCheck = false;
  const auth = fakeAuth(() =>
    failCheck ? Effect.fail(new AuthUnavailable({ cause: "offline" })) : Effect.succeedSome(robin),
  );
  vi.stubGlobal("fetch", (url: URL, options?: RequestInit) => {
    if (options?.method === undefined || options.method === "GET") {
      return Promise.resolve(locationResponse(url, [griggsPark], [griggsPark]));
    }
    failCheck = true;
    return Promise.resolve(Response.json({ _tag: "Unauthorized" }, { status: 401 }));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");

    yield* page.click(star);
    yield* page.expect(Locator.text("Retry session")).toExist();
    yield* page.expect(star).toHaveCount(0);
    yield* page.expect(Locator.attr("aria-label", "Robin, profile menu")).toHaveCount(0);
    yield* page.expect(Locator.text("Griggs Park")).toExist();
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), auth]), Effect.runPromise);
});

it("does not loop when a saved read keeps returning 401 for the same confirmed User", () => {
  let checks = 0;
  const auth = fakeAuth(() => {
    checks += 1;
    return Effect.succeedSome(robin);
  });
  vi.stubGlobal("fetch", (url: URL) =>
    Promise.resolve(
      url.pathname === savedPath
        ? Response.json({ _tag: "Unauthorized" }, { status: 401 })
        : Response.json([]),
    ),
  );

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(alert).toHaveText("Sign in again to see My Parks.");
    yield* TestHost.settle;
    expect(checks).toBe(2);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(Routes.Dashboard.href()), auth]), Effect.runPromise);
});

it("does not refetch unrelated Guests or Visits when starring a park", () => {
  const api = savedApi();
  const baseFetch = globalThis.fetch;
  const paths: string[] = [];
  vi.stubGlobal("fetch", (url: URL, options?: RequestInit) => {
    paths.push(new URL(url).pathname);
    return baseFetch(url, options);
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    paths.length = 0;

    yield* page.click(star);
    yield* api.answer("commit");
    expect(paths).not.toContain("/api/guests");
    expect(paths).not.toContain("/api/visits");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), SignedInLayer]), Effect.runPromise);
});

it("synchronizes two mounted App tabs across a real BroadcastChannel and shared session cookie", () => {
  const sam: User = { id: samId, name: "Sam", email: "sam@example.com" };
  let activeCookieUser: User | null = robin;
  const savedByUser = new Map<string, typeof griggsPark[]>([
    [robinId, []],
    [samId, [griggsPark]],
  ]);

  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const { pathname } = new URL(request.url);

    if (pathname === "/api/auth/get-session") {
      return Response.json(activeCookieUser === null ? null : { user: activeCookieUser, session: {} });
    }
    if (pathname === "/api/auth/sign-out") {
      activeCookieUser = null;
      return Response.json({ success: true });
    }
    if (pathname === "/api/auth/sign-in/email") {
      const body = (await request.json()) as { email: string };
      activeCookieUser = body.email === sam.email ? sam : robin;
      return Response.json({ user: activeCookieUser, session: {} });
    }
    if (request.method === "PUT" || request.method === "DELETE") {
      const expected = request.headers.get(SessionUserHeader);
      if (activeCookieUser === null || (expected !== null && expected !== activeCookieUser.id)) {
        return Response.json({ _tag: "Unauthorized" }, { status: 401 });
      }
      savedByUser.set(activeCookieUser.id, request.method === "PUT" ? [griggsPark] : []);
      return new Response(null, { status: 204 });
    }

    const viewer = activeCookieUser;
    return locationResponse(
      request.url,
      [griggsPark],
      viewer === null ? undefined : (savedByUser.get(viewer.id) ?? []),
      viewer?.id ?? robinId,
    );
  });

  const makeTab = Effect.fnUntraced(
    function* (_url: string) {
      const router = yield* Router.Router;
      const page = yield* Play.make(App, Router.props(Routes));
      return { page, router };
    },
    (effect, url) =>
      effect.pipe(
        Effect.provide(
          Layer.mergeAll(
            TestHost.layer(),
            TestHtmlHost.layer(),
            Router.memory({ routes: Routes, url }),
            TestApiClientLayer,
            Layer.provide(AuthLayer, TestConfigLayer),
          ),
        ),
      ),
  );

  return Effect.gen(function* () {
    const tabA = yield* makeTab(schedule);
    const tabB = yield* makeTab(Routes.Locations.href());

    yield* tabA.page.expect(Locator.attr("aria-label", "Robin, profile menu")).toExist();
    yield* tabA.page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* tabB.page.expect(Locator.attr("aria-label", "Robin, profile menu")).toExist();

    // Tab B signs out as Robin and signs in as Sam.
    yield* tabB.page.fire(Locator.attr("aria-label", "Robin, profile menu"), "click", { pointerType: "touch" });
    yield* tabB.page.click(Locator.attr("data-menu-item", "signOut"));
    yield* tabB.page.expect(Locator.attr("href", "/auth/sign-in")).toExist();

    yield* tabB.router.push(Routes.SignIn());
    yield* tabB.page.fire(Locator.attr("name", "email"), "input", { value: sam.email });
    yield* tabB.page.fire(Locator.attr("name", "password"), "input", { value: "test-password" });
    yield* tabB.page.fire(Locator.tag("form"), "submit");
    yield* tabB.page.expect(Locator.attr("aria-label", "Sam, profile menu")).toExist();

    // Tab A receives the BroadcastChannel signal and updates to Sam without modifying Sam's saved parks.
    yield* tabA.page.expect(Locator.attr("aria-label", "Sam, profile menu")).toExist();
    yield* tabA.page.expect(star).toHaveAttribute("aria-pressed", "true");
    expect(savedByUser.get(samId)).toEqual([griggsPark]);
  }).pipe(Effect.scoped, Effect.runPromise);
});
