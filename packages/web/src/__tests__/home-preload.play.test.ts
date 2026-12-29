import { Array, Effect, Layer } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer, BrowserHttpClientLayer } from "../lib/api/layer.js";
import { ApiClient } from "../lib/api/service.js";
import { AuthLayer } from "../lib/auth/layer.js";
import { HomePreloadLayer } from "../lib/home-preload/layer.js";
import { Routes } from "../routes/index.js";
import { griggsPark } from "./api.js";
import { robin } from "./auth.js";

const session = "/api/auth/get-session";
const saved = "/api/locations/saved";
const privateData = ["/api/guests?status=active", saved, "/api/visits"];

const unauthorized = () => Response.json({ _tag: "Unauthorized" }, { status: 401 });
const unavailable = () => new Response(null, { status: 503 });
const signedIn = () => Response.json({ user: robin, session: {} });
const signedOut = () => Response.json(null);
const parks = (title: string) => () => Response.json([{ ...griggsPark, title }]);

/** Answers each path in turn, then keeps giving its last answer. */
const api = (answers: Record<string, readonly (() => Response | Promise<Response>)[]>) => {
  const requests: string[] = [];

  vi.stubGlobal("fetch", (input: string | URL | Request) => {
    const { pathname, search } = new URL(input instanceof Request ? input.url : input);
    const path = `${pathname}${search}`;
    const turns = answers[path] ?? [() => Response.json([])];
    const asked = Array.countBy(requests, (request) => request === path);
    requests.push(path);

    return Promise.resolve((turns[Math.min(asked, turns.length - 1)] ?? unavailable)());
  });

  return requests;
};

const stored = new Map<string, string>();

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
  stored.set("pawtiful.authenticated", "1");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  stored.clear();
});

const PreloadLayer = HomePreloadLayer.pipe(Layer.provide(BrowserHttpClientLayer));

const mount = () => Play.make(App, Router.props(Routes));

const run = (
  test: (
    page: Effect.Success<ReturnType<typeof mount>>,
  ) => Effect.Effect<void, unknown, Router.Router | TestHost.TestHost | TestHtmlHost.TestHtmlHost | TestClock.TestClock>,
) =>
  mount().pipe(
    Effect.flatMap(test),
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer()),
      Router.memory({ routes: Routes, history: Router.memoryHistory(Routes.Dashboard.href()) }),
      Layer.merge(AuthLayer, ApiClientLayer).pipe(Layer.provide(PreloadLayer)),
    ]),
    Effect.runPromise,
  );

const greeting = Locator.text("Hey, Robin");
const alert = Locator.attr("role", "alert");

it("requests Home's data alongside the session check, and only once", () => {
  const check = Promise.withResolvers<Response>();
  const requests = api({ [session]: [() => check.promise], [saved]: [parks("Griggs Park")] });

  return run(
    Effect.fnUntraced(function* (page) {
      yield* TestHost.settle;
      expect(requests.toSorted()).toEqual([session, ...privateData].toSorted());
      yield* page.expect(Locator.text("Griggs Park")).toHaveCount(0);

      check.resolve(signedIn());
      yield* page.expect(greeting).toExist();
      yield* page.expect(Locator.text("Griggs Park")).toExist();
      yield* page.expect(Locator.text("You have no visits planned.")).toExist();
      expect(requests).toHaveLength(4);
    }),
  );
});

it("waits for the session check when the browser wasn't signed in", () => {
  stored.clear();
  const check = Promise.withResolvers<Response>();
  const requests = api({ [session]: [() => check.promise] });

  return run(
    Effect.fnUntraced(function* (page) {
      yield* TestHost.settle;
      expect(requests).toEqual([session]);

      check.resolve(signedIn());
      yield* page.expect(greeting).toExist();
      yield* page.expect(Locator.text("You have no visits planned.")).toExist();
      expect(requests).toHaveLength(4);
    }),
  );
});

it("leaves Home quietly when the session has expired", () => {
  api({ [session]: [signedOut], ...Object.fromEntries(privateData.map((path) => [path, [unauthorized]])) });

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.text("The dog park is better")).toExist();
      yield* page.expect(alert).toHaveCount(0);
    }),
  );
});

it("drops early replies when the session check fails, in case the next one finds another User", () => {
  const requests = api({
    [session]: [unavailable, signedIn],
    [saved]: [parks("Someone else's park"), parks("Griggs Park")],
  });

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(Locator.text("Try again"));
      yield* page.expect(greeting).toExist();
      yield* page.expect(Locator.text("Griggs Park")).toExist();
      yield* page.expect(Locator.text("Someone else's park")).toHaveCount(0);
      expect(Array.countBy(requests, (path) => path === saved)).toBe(2);
    }),
  );
});

it("asks again when an early request failed", () => {
  api({ [session]: [signedIn], [saved]: [unavailable, parks("Griggs Park")] });

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.text("Griggs Park")).toExist();
      yield* page.expect(alert).toHaveCount(0);
    }),
  );
});

it.each([
  ["10 seconds pass", TestClock.adjust("10 seconds")],
  ["the User changes something", ApiClient.use(({ locations }) => locations.unsave({ params: { locationId: griggsPark.id } }))],
] as const)("drops early replies nobody used once %s", (_, happens) => {
  const requests = api({
    [saved]: [parks("Old park"), parks("Griggs Park")],
    [`/api/locations/${griggsPark.id}/saved`]: [() => new Response(null, { status: 204 })],
  });

  return Effect.gen(function* () {
    const { locations } = yield* ApiClient;
    yield* Effect.promise(() => vi.waitFor(() => { expect(requests).toContain(saved); }));

    yield* happens;
    expect((yield* locations.listSaved())[0]?.title).toBe("Griggs Park");
  }).pipe(
    Effect.provide(ApiClientLayer.pipe(Layer.provide(PreloadLayer), Layer.provideMerge(TestClock.layer()))),
    Effect.runPromise,
  );
});
