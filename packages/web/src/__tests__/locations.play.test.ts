import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Deferred, Duration, Effect, Layer, Match, Option } from "effect";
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
    yield* page.expect(Locator.className("session-splash")).toExist();
    expect(requests).toHaveLength(0);

    yield* Deferred.succeed(session, Option.none());
    yield* page.expect(Locator.attr("href", Routes.Location.href({ params: { id: griggsPark.id } }))).toExist();
    yield* page.expect(Locator.className("parks__name")).toHaveText("Griggs Park");
    yield* page.expect(Locator.className("parks__address")).toHaveText("Brookline, MA");
    yield* page.expect(Locator.attr("aria-pressed")).toHaveCount(0);

    expect(requests[0]?.credentials).toBe("include");
    expect(requests[0]?.method).toBe("GET");
    expect(requests[0]?.url).toBe("https://api.example.com/api/locations");

    const router = yield* Router.Router;
    yield* router.push(Routes.Location({ params: { id: griggsPark.id } }));
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    yield* page.expect(Locator.className("page__meta")).toHaveText("Today · 33 Griggs Road, Brookline, MA 02446");
    yield* page.expect(Locator.attr("aria-pressed")).toHaveCount(0);
    expect(requests[1]?.url).toBe(`https://api.example.com/api/locations/${griggsPark.id}`);
    expect(requests).toHaveLength(2);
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
    yield* router.push(Routes.Location({ params: { id } }));
    yield* page.expect(Locator.text("Loading park…")).toExist();
    yield* page.expect(nav).toExist();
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

const signedIn = fakeAuth((action) =>
  Match.value(action).pipe(
    Match.tag("SignOut", () => Effect.succeedNone),
    Match.tag("GetSession", "SignIn", "SignUp", () => Effect.succeedSome({ name: "Robin", email: "robin@example.com" })),
    Match.exhaustive,
  ),
);
const star = Locator.attr("aria-label", "Griggs Park in My Parks");
const savedPath = "/api/locations/saved";
const savedParkPath = `/api/locations/${griggsPark.id}/saved`;
const park = Routes.Location({ params: { id: griggsPark.id } });
const schedule = Routes.Location.href({ params: { id: griggsPark.id } });
const marker = Locator.attr("data-icon", "star");

it.each([Routes.Locations.href(), Routes.Dashboard.href()])("prefetches the park on link intent from %s and reuses the pending request", (url) => {
  const detail = `/api/locations/${griggsPark.id}`;
  const response = Promise.withResolvers<Response>();
  const requests: string[] = [];
  vi.stubGlobal("fetch", (url: URL) => {
    const path = new URL(url).pathname;
    requests.push(path);
    return path === detail ? response.promise : Promise.resolve(locationResponse(url, [griggsPark], [griggsPark]));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const router = yield* Router.Router;
    yield* page.expect(Locator.attr("href", schedule)).toExist();
    expect(requests).not.toContain(detail);
    const before = requests.length;

    yield* router.intent(schedule);
    yield* TestHost.settle;
    expect(router.location().url).toBe(url);
    expect(requests.slice(before)).toEqual([detail]);

    yield* router.push(park);
    yield* page.expect(Locator.text("Loading park…")).toExist();
    response.resolve(Response.json(griggsPark));
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    expect(requests.filter((path) => path === detail)).toHaveLength(1);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(url), signedIn]), Effect.runPromise);
});

it("saves and removes a park from its schedule without navigating away", () => {
  let saved = false;
  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => {
    const path = new URL(url).pathname;
    if (options.method === "GET") return Promise.resolve(locationResponse(url, [griggsPark], saved ? [griggsPark] : []));

    expect(path).toBe(savedParkPath);
    saved = options.method === "PUT";
    return Promise.resolve(new Response(null, { status: 204 }));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* page.click(star);
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* page.click(star);
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), signedIn]), Effect.runPromise);
});

it("saves once, shows the saved park on Home after a fresh mount and removes it from its schedule", async () => {
  const response = Promise.withResolvers<Response>();
  let refreshStarted = false;
  const refresh = Promise.withResolvers<Response>();
  const writes: string[] = [];
  let saved = false;

  vi.stubGlobal("fetch", async (url: URL, options: RequestInit) => {
    const request = new Request(url, options);
    const path = new URL(request.url).pathname;
    if (path === savedPath) {
      if (!saved) return Response.json([]);

      refreshStarted = true;
      return (await refresh.promise).clone();
    }

    if (request.method === "GET") return locationResponse(url, [griggsPark]);

    writes.push(`${request.method} ${path}`);
    if (request.method === "PUT") {
      const result = await response.promise;
      saved = true;
      return result;
    }
    saved = false;
    return new Response(null, { status: 204 });
  });

  await Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* page.click(star);
    yield* page.expect(star).toHaveAttribute("aria-busy", "true");
    yield* page.fire(star, "click");
    yield* page.expectIgnored();

    response.resolve(new Response(null, { status: 204 }));
    yield* TestHost.settle;
    expect(refreshStarted).toBe(true);
    yield* page.expect(star).toHaveAttribute("aria-busy", "true");
    yield* page.expect(star).toHaveAttribute("disabled", false);
    refresh.resolve(Response.json([griggsPark]));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    expect(writes).toEqual([`PUT ${savedParkPath}`]);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), signedIn]), Effect.runPromise);

  await Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.text("My Parks")).toExist();
    yield* page.expect(Locator.attr("href", schedule)).toExist();
    yield* page.expect(marker).toHaveCount(0);

    const router = yield* Router.Router;
    yield* router.push(Routes.Locations());
    yield* page.expect(marker).toHaveCount(1);
    yield* page.expect(star).toHaveCount(0);

    yield* router.push(park);
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* page.click(star);
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    expect(writes).toEqual([`PUT ${savedParkPath}`, `DELETE ${savedParkPath}`]);

    yield* router.push(Routes.Dashboard());
    yield* page.expect(Locator.text("Open a park and select the star beside its name to save it here.")).toExist();
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(Routes.Dashboard.href()), signedIn]), Effect.runPromise);
});

it("keeps browsing available when My Parks fails and lets the User retry", () => {
  let failed = true;
  vi.stubGlobal("fetch", (url: URL) => {
    if (new URL(url).pathname !== savedPath) return Promise.resolve(locationResponse(url, [griggsPark]));
    return Promise.resolve(failed ? new Response(null, { status: 503 }) : Response.json([]));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(Locator.attr("href", schedule)).toExist();
    yield* page.expect(marker).toHaveCount(0);
    yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);

    const router = yield* Router.Router;
    yield* router.push(park);
    yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
    yield* page.expect(Locator.attr("role", "alert")).toHaveText("We couldn’t load My Parks.");
    yield* page.expect(star).toHaveCount(0);

    failed = false;
    yield* page.click(Locator.text("Try again"));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(), signedIn]), Effect.runPromise);
});

it.each([
  ["PUT", false, true],
  ["DELETE", true, false],
] as const)("trusts the saved list when the %s response is lost after commit", (method, before, after) => {
  const refresh = Promise.withResolvers<Response>();
  const writes: string[] = [];
  let changedElsewhere = false;

  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => {
    const request = new Request(url, options);
    if (request.method === "GET") {
      if (new URL(url).pathname === savedPath && writes.length > 0 && !changedElsewhere) return refresh.promise;
      return Promise.resolve(locationResponse(url, [griggsPark], before ? [griggsPark] : []));
    }
    writes.push(request.method);
    return Promise.reject(new TypeError("Connection lost"));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const alert = Locator.attr("role", "alert");
    yield* page.expect(star).toHaveAttribute("aria-pressed", String(before));
    yield* page.click(star);
    yield* TestHost.settle;
    yield* page.expect(star).toHaveAttribute("aria-busy", "true");
    yield* page.expect(alert).toHaveCount(0);

    refresh.resolve(Response.json(after ? [griggsPark] : []));
    yield* page.expect(star).toHaveAttribute("aria-pressed", String(after));
    yield* page.expect(alert).toHaveCount(0);
    expect(writes).toEqual([method]);

    yield* TestHost.setVisible(false);
    changedElsewhere = true;
    yield* TestHost.setVisible(true);
    yield* page.expect(star).toHaveAttribute("aria-pressed", String(before));
    yield* page.expect(alert).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), signedIn]), Effect.runPromise);
});

it("offers one retry when both the save and the saved list fail", () => {
  let offline = false;
  vi.stubGlobal("fetch", (url: URL) =>
    Promise.resolve(offline ? new Response(null, { status: 503 }) : locationResponse(url, [griggsPark])),
  );

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    offline = true;
    yield* page.click(star);
    yield* page.expect(Locator.attr("role", "alert")).toHaveText("We couldn’t load My Parks.");
    offline = false;
    yield* page.click(Locator.text("Try again"));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* page.expect(Locator.attr("role", "alert")).toHaveText("We couldn’t update My Parks. Try again.");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), signedIn]), Effect.runPromise);
});

it("keeps the saved state when removing a park fails", () => {
  vi.stubGlobal("fetch", (url: URL, options: RequestInit) =>
    Promise.resolve(
      options.method === "DELETE" ? new Response(null, { status: 503 }) : locationResponse(url, [griggsPark], [griggsPark]),
    ),
  );

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
    yield* page.click(star);
    yield* page.expect(Locator.attr("role", "alert")).toHaveText("We couldn’t update My Parks. Try again.");
    yield* page.expect(star).toHaveAttribute("aria-pressed", "true");
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), signedIn]), Effect.runPromise);
});

it("reports a save that fails after returning to the park, then clears it on leaving", () => {
  const response = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => {
    if (options.method === "PUT") return response.promise;
    return Promise.resolve(locationResponse(url, [griggsPark]));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    const router = yield* Router.Router;
    const alert = Locator.attr("role", "alert");

    yield* page.click(star);
    yield* router.push(Routes.Locations());
    yield* page.expect(Locator.attr("href", schedule)).toExist();
    yield* router.push(park);
    yield* page.expect(star).toHaveAttribute("aria-busy", "true");

    response.resolve(new Response(null, { status: 503 }));
    yield* page.expect(alert).toHaveText("We couldn’t update My Parks. Try again.");
    yield* router.push(Routes.Locations());
    yield* page.expect(Locator.attr("href", schedule)).toExist();
    yield* router.push(park);
    yield* page.expect(alert).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), signedIn]), Effect.runPromise);
});

it("finishes saving when the User goes straight to Home", () => {
  const response = Promise.withResolvers<Response>();
  let saved = false;
  vi.stubGlobal("fetch", async (url: URL, options: RequestInit) => {
    if (options.method === "PUT") {
      const result = await response.promise;
      saved = !options.signal?.aborted;
      return result;
    }
    return locationResponse(url, [griggsPark], saved ? [griggsPark] : []);
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.click(star);

    const router = yield* Router.Router;
    yield* router.push(Routes.Dashboard());
    yield* page.expect(Locator.text("My Parks")).toExist();

    response.resolve(new Response(null, { status: 204 }));
    yield* page.expect(Locator.attr("href", schedule)).toExist();
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), signedIn]), Effect.runPromise);
});

it("clears failed updates on sign-out without leaving the schedule", () => {
  vi.stubGlobal("fetch", (url: URL, options: RequestInit) =>
    Promise.resolve(
      options.method === "DELETE" ? new Response(null, { status: 503 }) : locationResponse(url, [griggsPark], [griggsPark]),
    ),
  );

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.click(star);
    yield* page.expect(Locator.attr("role", "alert")).toExist();

    yield* page.fire(Locator.attr("aria-label", "Robin, profile menu"), "click", { pointerType: "touch" });
    yield* page.click(Locator.attr("data-menu-item", "signOut"));
    yield* page.expect(Locator.text("Griggs Park")).toExist();
    yield* page.expect(star).toHaveCount(0);
    yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), signedIn]), Effect.runPromise);
});

it("keeps simultaneous updates independent when one save fails", () => {
  const east = { ...griggsPark, id: LocationId.make("saved-east01"), title: "East Park" };
  const other = Locator.attr("aria-label", "East Park in My Parks");
  const response = Promise.withResolvers<Response>();
  let saved = false;

  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => {
    if (options.method === "GET") return Promise.resolve(locationResponse(url, [griggsPark, east], saved ? [east] : []));
    if (new URL(url).pathname === savedParkPath) return response.promise;

    saved = true;
    return Promise.resolve(new Response(null, { status: 204 }));
  });

  return Effect.gen(function* () {
    const page = yield* Play.make(App, Router.props(Routes));
    yield* page.click(star);
    const router = yield* Router.Router;
    yield* router.push(Routes.Location({ params: { id: east.id } }));
    yield* page.click(other);
    yield* page.expect(other).toHaveAttribute("aria-pressed", "true");

    response.resolve(new Response(null, { status: 503 }));
    yield* TestHost.settle;
    yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);
    yield* page.expect(other).toHaveAttribute("aria-pressed", "true");
    yield* router.push(park);
    yield* page.expect(star).toHaveAttribute("aria-pressed", "false");
    yield* page.expect(Locator.attr("role", "alert")).toHaveCount(0);
  }).pipe(Effect.scoped, Effect.provide([LocationsTestLayer(schedule), signedIn]), Effect.runPromise);
});
