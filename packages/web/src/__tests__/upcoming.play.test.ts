import { DateTime, Duration, Effect, Layer } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer } from "../lib/api/layer.js";
import { Routes } from "../routes/index.js";
import { griggsPark, locationResponse } from "./api.js";
import { fakeAuth, robin } from "./auth.js";

const now = "2026-12-18T18:14:00-05:00";
const written = { createdAt: now, updatedAt: now };

const dog = (name: string) => ({
  id: crypto.randomUUID(),
  userId: robin.id,
  name,
  photo: `https://example.com/${name}.jpg`,
  archivedAt: null,
  ...written,
});
const wren = dog("Wren");
const otis = dog("Otis");

const visit = (startsAt: string, guests: readonly (typeof wren)[]) => {
  const eventId = crypto.randomUUID();

  return {
    id: crypto.randomUUID(),
    eventId,
    userId: robin.id,
    guestIds: guests.map(({ id }) => id),
    ...written,
    event: {
      id: eventId,
      _tag: "implicit",
      locationId: griggsPark.id,
      startsAt,
      details: { _tag: "implicit" },
      ...written,
      location: griggsPark,
    },
  };
};

const run = (
  visits: () => Response | Promise<Response>,
  test: (
    page: Effect.Success<ReturnType<typeof mount>>,
  ) => Effect.Effect<void, unknown, TestHost.TestHost | TestClock.TestClock>,
) => {
  vi.stubGlobal("fetch", (url: URL) => {
    if (url.pathname === "/api/visits") return Promise.resolve(visits());
    if (url.pathname === "/api/guests") return Promise.resolve(Response.json([wren, otis]));
    return Promise.resolve(locationResponse(url, [griggsPark]));
  });

  return Effect.gen(function* () {
    yield* TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe(now)));
    yield* test(yield* mount());
  }).pipe(
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), ApiClientLayer),
      Router.memory({ routes: Routes, history: Router.memoryHistory(Routes.Dashboard.href()) }),
      fakeAuth(() => Effect.succeedSome(robin)),
    ]),
    Effect.runPromise,
  );
};

const mount = () => Play.make(App, Router.props(Routes));

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const rows = Locator.className("row");
const park = Routes.Location.href({ params: { id: griggsPark.id } });

it("lists your Visits in the park's time, each linking to its day", () =>
  run(
    () =>
      Response.json([
        visit("2026-12-19T00:00:00.000Z", [wren, otis]),
        visit("2026-12-19T15:30:00.000Z", [otis]),
        visit("2026-12-25T15:30:00.000Z", [otis]),
      ]),
    Effect.fnUntraced(function* (page) {
      yield* page.expect(rows).toHaveCount(3);
      yield* page
        .expect(Locator.attr("href", park))
        .toHaveText(/Griggs Park.*Today.*7:00 pm.*with Wren and Otis/);
      yield* page
        .expect(Locator.attr("href", `${park}?day=2026-12-19`))
        .toHaveText(/Griggs Park.*Tomorrow.*10:30 am.*with Otis/);
      yield* page.expect(Locator.attr("href", `${park}?day=2026-12-25`)).toHaveText(/Friday, December 25/);
    }),
  ));

it("drops a Visit once its half hour ends", () =>
  run(
    () => Response.json([visit("2026-12-18T23:00:00.000Z", [wren])]),
    Effect.fnUntraced(function* (page) {
      yield* page.expect(rows).toHaveCount(1);
      yield* TestClock.adjust(Duration.minutes(16));
      yield* page.expect(rows).toHaveCount(0);
      yield* page.expect(Locator.text("You have no visits planned.")).toExist();
    }),
  ));

it("says when your Visits can't load instead of that there are none", () =>
  run(
    () => new Response(null, { status: 503 }),
    Effect.fnUntraced(function* (page) {
      yield* page
        .expect(Locator.attr("role", "alert"))
        .toHaveText("We couldn’t load your visits. Please refresh the page.");
      yield* page.expect(Locator.text("You have no visits planned.")).toHaveCount(0);
    }),
  ));

it.each([
  ["your Visits", () => [visit("2026-12-19T00:00:00.000Z", [wren])], Locator.attr("href", park)],
  ["the empty card", () => [], Locator.text("You have no visits planned.")],
] as const)("holds Upcoming's place while it loads, then shows %s", (_, visits, loaded) => {
  const answer = Promise.withResolvers<Response>();

  return run(
    () => answer.promise,
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.text("Upcoming")).toExist();
      yield* page.expect(Locator.text("Loading your visits…")).toExist();
      yield* page.expect(Locator.text("Loading My Parks…")).toHaveCount(0);
      yield* page.expect(Locator.className("session-loading")).toHaveCount(0);
      yield* page.expect(loaded).toHaveCount(0);

      answer.resolve(Response.json(visits()));
      yield* page.expect(loaded).toExist();
      yield* page.expect(Locator.className("skeleton-list")).toHaveCount(0);
    }),
  );
});

it("keeps your Visits on screen while they refresh", () => {
  const visits = vi
    .fn<() => Response | Promise<Response>>(() => Promise.withResolvers<Response>().promise)
    .mockReturnValueOnce(Response.json([visit("2026-12-19T00:00:00.000Z", [wren])]));

  return run(
    visits,
    Effect.fnUntraced(function* (page) {
      yield* page.expect(rows).toHaveCount(1);
      yield* TestClock.adjust(Duration.seconds(16));
      yield* TestHost.setVisible(false);
      yield* TestHost.setVisible(true);
      yield* TestHost.settle;
      expect(visits).toHaveBeenCalledTimes(2);
      yield* page.expect(rows).toHaveCount(1);
      yield* page.expect(Locator.className("skeleton-list")).toHaveCount(0);
    }),
  );
});
