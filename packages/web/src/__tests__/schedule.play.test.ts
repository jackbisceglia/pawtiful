import { Array, DateTime, Duration, Effect, Layer } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer } from "../lib/api/layer.js";
import { Routes } from "../routes/index.js";
import { eventAt, griggsPark, locationResponse } from "./api.js";
import { fakeAuth } from "./auth.js";

const maya = { id: crypto.randomUUID(), displayName: "Maya R.", photo: null };
const birdie = { id: crypto.randomUUID(), name: "Birdie", photo: "https://example.com/birdie.jpg" };
const mochi = { id: crypto.randomUUID(), name: "Mochi", photo: "https://example.com/mochi.jpg" };

const now = "2026-12-18T18:14:00-05:00";

const run = (
  url: string,
  events: readonly { readonly startsAt: string }[] | Promise<Response> | "unavailable",
  test: (
    page: Effect.Success<ReturnType<typeof mount>>,
    requests: readonly URL[],
    history: ReturnType<typeof Router.memoryHistory>,
  ) => Effect.Effect<void, unknown, Router.Router | TestHost.TestHost | TestHtmlHost.TestHtmlHost | TestClock.TestClock>,
  startsAt = now,
) => {
  const history = Router.memoryHistory(url);
  const requests: URL[] = [];

  vi.stubGlobal("fetch", (url: URL) => {
    if (!url.pathname.endsWith("/events")) return Promise.resolve(locationResponse(url, [griggsPark]));

    requests.push(url);
    if (events === "unavailable") return Promise.resolve(new Response(null, { status: 503 }));
    if (events instanceof Promise) return events;

    const from = url.searchParams.get("from") ?? "";
    const to = url.searchParams.get("to") ?? "";
    return Promise.resolve(Response.json(Array.filter(events, ({ startsAt }) => startsAt >= from && startsAt < to)));
  });

  return Effect.gen(function* () {
    yield* TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe(startsAt)));
    const page = yield* mount();
    yield* test(page, requests, history);
  }).pipe(
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), ApiClientLayer),
      Router.memory({ routes: Routes, history }),
      fakeAuth(() => Effect.succeedNone),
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

const park = Routes.Location.href({ params: { id: griggsPark.id } });
const day = Locator.className("day-bar__label");
const slots = Locator.className("slot");
const who = (time: string) => Locator.attr("aria-label", `See who is going at ${time}`);

const evening = eventAt("2026-12-19T00:00:00.000Z", [{ user: maya, guests: [birdie, mochi] }]);

it("shows anyone the day's slots in the park's time, with who's going and their owner", () =>
  run(
    park,
    [evening],
    Effect.fnUntraced(function* (page, requests) {
      yield* page.expect(day).toHaveText("Today Friday, December 18");
      yield* page.expect(slots).toHaveCount(48);
      yield* page.expect(Locator.className("now-line")).toHaveAttribute("aria-label", "Now, 6:14 pm");
      yield* page.expect(Locator.className("slot--past")).toHaveCount(36);

      expect(requests[0]?.searchParams.get("from")).toBe("2026-12-18T05:00:00.000Z");
      expect(requests[0]?.searchParams.get("to")).toBe("2026-12-19T05:00:00.000Z");

      yield* page.expect(Locator.attr("alt", "Birdie")).toHaveAttribute("src", birdie.photo);
      yield* page.click(who("7:00 pm"));
      const list = Locator.className("who-list");
      yield* page.expect(list).toHaveText(/Birdie.*Maya R\..*Mochi.*Maya R\./);
    }),
  ));

it("moves between days in one history entry and returns to today", () =>
  run(
    park,
    [evening, eventAt("2026-12-19T15:00:00.000Z", [{ user: maya, guests: [mochi] }])],
    Effect.fnUntraced(function* (page, _, history) {
      const tomorrow = Routes.Location.href({ params: { id: griggsPark.id } }) + "?day=2026-12-19";

      yield* page.expect(who("7:00 pm")).toExist();
      yield* page.click(Locator.attr("aria-label", "Next day"));
      yield* page.expect(day).toHaveText("Tomorrow Saturday, December 19");
      yield* page.expect(who("10:00 am")).toExist();
      yield* page.expect(who("7:00 pm")).toHaveCount(0);
      yield* page.expect(Locator.className("now-line")).toHaveCount(0);
      yield* page.expect(Locator.className("slot--past")).toHaveCount(0);
      expect(history.entries()).toEqual([tomorrow]);

      yield* page.click(Locator.className("now-pill"));
      yield* page.expect(day).toHaveText("Today Friday, December 18");
      expect(history.entries()).toEqual([park]);

      yield* page.click(Locator.className("day-end"));
      yield* page.expect(day).toHaveText("Tomorrow Saturday, December 19");
      yield* page.expect(Locator.className("day-end")).toHaveText("Sunday December 20");
      expect(history.entries()).toEqual([tomorrow]);
    }),
  ));

it.each(["2026-02-30", "soon"])("shows today for the invalid day %s", (value) =>
  run(
    `${park}?day=${value}`,
    [],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(day).toHaveText("Today Friday, December 18");
    }),
  ));

it("moves on to the next slot and the next day as time passes", () =>
  run(
    park,
    [],
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.className("slot--past")).toHaveCount(46);
      yield* page.expect(Locator.className("slot--opening")).toHaveAttribute("data-slot", String(22 * 60));

      yield* TestClock.adjust(Duration.minutes(2));
      yield* page.expect(Locator.className("now-line")).toHaveAttribute("aria-label", "Now, 11:30 pm");
      yield* page.expect(Locator.className("slot--past")).toHaveCount(47);
      yield* page.expect(Locator.className("slot--opening")).toHaveAttribute("data-slot", String(22 * 60 + 30));

      yield* TestClock.adjust(Duration.minutes(30));
      yield* page.expect(day).toHaveText("Today Saturday, December 19");
      yield* page.expect(Locator.className("slot--past")).toHaveCount(0);
    }),
    // Close to midnight, because simulating a whole evening takes seconds.
    "2026-12-18T23:28:00-05:00",
  ));

it("shows a new Visit without a reload", () => {
  const events: (typeof evening)[] = [];

  return run(
    park,
    events,
    Effect.fnUntraced(function* (page) {
      yield* page.expect(slots).toHaveCount(48);
      yield* page.expect(who("7:00 pm")).toHaveCount(0);

      events.push(evening);
      yield* TestClock.adjust(Duration.minutes(1));
      yield* page.expect(who("7:00 pm")).toExist();
    }),
  );
});

it("holds the schedule's place while a day loads", () => {
  const answer = Promise.withResolvers<Response>();

  return run(
    park,
    answer.promise,
    Effect.fnUntraced(function* (page) {
      const times = Locator.attr("data-slot");

      yield* page.expect(day).toHaveText("Today Friday, December 18");
      yield* page.expect(Locator.text("Loading visits…")).toExist();
      yield* page.expect(Locator.className("session-loading")).toHaveCount(0);
      yield* page.expect(times).toHaveCount(0);

      answer.resolve(Response.json([evening]));
      yield* page.expect(times).toHaveCount(48);
      yield* page.expect(slots).toHaveCount(48);
    }),
  );
});

it("says when the day's visits can't load, and keeps the park", () =>
  run(
    park,
    "unavailable",
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("role", "alert")).toHaveText(
        "We couldn’t load the visits for this day. Please refresh the page.",
      );
      yield* page.expect(Locator.tag("h1")).toHaveText("Griggs Park");
      yield* page.expect(slots).toHaveCount(0);
    }),
  ));

it("tells a visitor about the park, with directions and its flyer", () =>
  run(
    park,
    [],
    Effect.fnUntraced(function* (page) {
      const about = Locator.className("sheet");

      yield* page.click(Locator.attr("aria-label", "About Griggs Park"));
      yield* page.expect(about).toHaveText(/33 Griggs Road, Brookline, MA 02446.*Every time here is in Eastern Time/);
      yield* page.expect(Locator.text("Print a flyer")).toHaveAttribute("href", `${park}/flyer`);

      yield* page.click("Done");
      yield* page.expect(about).toHaveCount(0);
    }),
  ));
