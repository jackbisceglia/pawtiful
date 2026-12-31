import { CreateGuestInput } from "@pawtiful/core/modules/guests/contract/schema";
import { ScheduleVisitInput } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, DateTime, Deferred, Effect, Layer, Option } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import type { User } from "../lib/auth/schema.js";
import { Routes } from "../routes/index.js";
import { eventAt, griggsPark, guestNamed, locationResponse, robinId, samId } from "./api.js";
import { AuthAction, fakeAuth, fakeAuthChanges } from "./auth.js";
import { TestApiClientLayer } from "./config.js";
import { decodeBody, stubFetch } from "./fetch.js";
import { stubImages } from "./photo.js";

const now = "2026-12-18T18:14:00-05:00";
const sevenPm = "2026-12-19T00:00:00.000Z";

const robin: User = { id: robinId, email: "robin@example.com", name: "Robin" };
const you = { id: robin.id, displayName: "Robin", photo: null };
const maya = { id: crypto.randomUUID(), displayName: "Maya R.", photo: null };

const wren = guestNamed("Wren");
const otis = guestNamed("Otis");
const birdie = guestNamed("Birdie");

type Refusal = { readonly status: number; readonly body?: object };

type ParkFixture = {
  readonly guests: readonly (typeof wren)[];
  readonly events?: readonly ReturnType<typeof eventAt>[];
  readonly after?: readonly ReturnType<typeof eventAt>[];
};

/** The parts of the API the park page uses. Saving a Visit turns `events` into `after`. */
const parkApi = ({ guests, events = [], after = [] }: ParkFixture) => {
  const api = { guests, events, after, upcoming: Effect.sync(() => Response.json([])), writes: Array.empty<string>(), refusal: Option.none<Refusal>(), saved: Effect.void };

  const write = Effect.fnUntraced(function* (request: Request, path: string) {
    const body = yield* Effect.promise(() => request.clone().text());
    api.writes.push(`${request.method} ${path} ${body}`.trim());
    yield* api.saved;

    if (Option.isSome(api.refusal)) {
      return Response.json(api.refusal.value.body ?? {}, { status: api.refusal.value.status });
    }
    if (path === "/api/guests") {
      const guest = guestNamed((yield* decodeBody(CreateGuestInput, request)).name);
      api.guests = Array.append(api.guests, guest);
      return Response.json(guest, { status: 201 });
    }

    api.events = api.after;
    if (request.method === "DELETE") return new Response(null, { status: 204 });

    const { guestIds } = yield* decodeBody(ScheduleVisitInput, request);
    const ids = { id: crypto.randomUUID(), eventId: crypto.randomUUID(), userId: robin.id };
    return Response.json({ ...ids, guestIds, createdAt: now, updatedAt: now }, { status: 201 });
  });

  stubFetch((request) => {
    const { pathname } = new URL(request.url);
    if (request.method !== "GET") return write(request, pathname);

    if (pathname === "/api/visits") return api.upcoming;

    return Effect.sync(() => {
      if (pathname === "/api/guests") return Response.json(api.guests);
      if (pathname.endsWith("/events")) return Response.json(api.events);
      return locationResponse(request.url, [griggsPark]);
    });
  });

  return api;
};

const run = (
  session: Option.Option<User>,
  test: (
    page: Effect.Success<ReturnType<typeof mount>>,
    history: ReturnType<typeof Router.memoryHistory>,
  ) => Effect.Effect<void, unknown, Router.Router | TestHost.TestHost | TestHtmlHost.TestHtmlHost | TestClock.TestClock>,
) => {
  const history = Router.memoryHistory(park);
  let current = session;

  return Effect.gen(function* () {
    yield* TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe(now)));
    const page = yield* mount();
    yield* test(page, history);
  }).pipe(
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), TestApiClientLayer),
      Router.memory({ routes: Routes, history }),
      fakeAuth((action) =>
        Effect.sync(() => {
          if (AuthAction.$is("SignIn")(action)) current = Option.some(robin);
          return current;
        }),
      ),
    ]),
    Effect.runPromise,
  );
};

const mount = () => Play.make(App, Router.props(Routes));

afterEach(() => {
  vi.unstubAllGlobals();
});

const park = Routes.Location.href({ params: { id: griggsPark.id } });
const join = Locator.attr("aria-label", "Join, 7:00 pm");
const going = Locator.attr("aria-label", "Going, 7:00 pm");
const who = Locator.attr("aria-label", "See who is going at 7:00 pm");
const sheet = Locator.className("sheet");
const chips = Locator.className("chip");
const alert = Locator.attr("role", "alert");

it("schedules a Visit with every dog, and shows them on the schedule", () => {
  const api = parkApi({ guests: [wren, otis], after: [eventAt(sevenPm, [{ user: you, guests: [wren, otis] }])] });

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(join);
      yield* page.expect(sheet).toHaveText(/Visit at 7:00 pm.*Today, Friday, Dec 18 at Griggs Park/);
      yield* page.expect(chips).toHaveCount(2);
      yield* page.click("I’m going");

      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(going).toExist();
      expect(api.writes).toEqual([
        `POST /api/visits ${JSON.stringify({ locationId: griggsPark.id, startsAt: sevenPm, guestIds: [wren.id, otis.id] })}`,
      ]);

      yield* page.click(who);
      yield* page.expect(Locator.className("who-list")).toHaveText(/Wren.*Yours.*Otis.*Yours/);
    }),
  );
});

it("joins other dogs with only the ones chosen, and lists your own first", () => {
  const others = { user: maya, guests: [birdie] };
  const api = parkApi({
    guests: [wren, otis],
    events: [eventAt(sevenPm, [others])],
    after: [eventAt(sevenPm, [others, { user: you, guests: [otis] }])],
  });

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(join);
      yield* page.click(Locator.text("Wren"));
      yield* page.click(Locator.text("Otis"));
      yield* page.expect(Locator.attr("disabled", "")).toHaveText("I’m going");
      yield* page.click(Locator.text("Otis"));
      yield* page.click("I’m going");

      yield* page.expect(going).toExist();
      expect(api.writes).toHaveLength(1);
      expect(api.writes[0]).toContain(JSON.stringify([otis.id]));

      yield* page.click(who);
      yield* page.expect(Locator.className("who-list")).toHaveText(/Otis.*Yours.*Birdie.*Maya R\./);
    }),
  );
});

it("cancels your Visit and leaves everyone else's", () => {
  const others = { user: maya, guests: [birdie] };
  const event = eventAt(sevenPm, [others, { user: you, guests: [wren] }]);
  const api = parkApi({ guests: [wren], events: [event], after: [eventAt(sevenPm, [others])] });

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(going);
      yield* page.expect(sheet).toHaveText(/You’re going at 7:00 pm.*Wren/);
      yield* page.click("Cancel visit");

      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(join).toExist();
      yield* page.expect(Locator.attr("alt", "Birdie")).toExist();
      yield* page.expect(Locator.attr("alt", "Wren")).toHaveCount(0);
      expect(api.writes).toEqual([`DELETE /api/visits/${event.visits[1]?.visitId ?? ""}`]);
    }),
  );
});

it("asks for a first dog, then returns to the same time", () => {
  parkApi({ guests: [], after: [eventAt(sevenPm, [{ user: you, guests: [guestNamed("Biscuit")] }])] });
  stubImages();

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(join);
      yield* page.expect(sheet).toHaveText(/Add a dog.*You need a dog to join at 7:00 pm\./);

      yield* page.fire(Locator.attr("name", "guest-name"), "input", { value: "Biscuit" });
      yield* page.fire(Locator.attr("name", "photo"), "change", { files: [new File(["photo"], "biscuit.jpg")] });
      yield* page.expect(Locator.text("Change photo")).toExist();
      yield* page.fire(Locator.className("guest-form"), "submit");

      yield* page.expect(chips).toHaveText("Biscuit");
      yield* page.click("I’m going");
      yield* page.expect(going).toExist();
    }),
  );
});

it("signs a visitor in, then opens the time they chose", () => {
  parkApi({ guests: [wren] });

  return run(
    Option.none(),
    Effect.fnUntraced(function* (page, history) {
      yield* page.click(join);
      yield* page.expect(Locator.attr("name", "password")).toExist();
      yield* page.expect(sheet).toHaveCount(0);

      yield* page.fire(Locator.attr("name", "email"), "input", { value: robin.email });
      yield* page.fire(Locator.attr("name", "password"), "input", { value: "test-password" });
      yield* page.fire(Locator.tag("form"), "submit");

      yield* page.expect(sheet).toHaveText(/Visit at 7:00 pm/);
      expect(history.entries()[0]).toBe(park);
    }),
  );
});

it.each<[Refusal, string]>([
  [{ status: 503 }, "We couldn’t save that. Please try again."],
  [{ status: 401, body: { _tag: "Unauthorized" } }, "Sign in again to change your visits."],
  [
    { status: 422, body: { _tag: "VisitAlreadyPassed", startsAt: sevenPm } },
    "This time has passed. Please choose a later one.",
  ],
])("keeps your choices and explains a refused Visit", (refusal, message) => {
  const api = parkApi({ guests: [wren, otis], after: [eventAt(sevenPm, [{ user: you, guests: [wren] }])] });
  api.refusal = Option.some(refusal);

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(join);
      yield* page.click(Locator.text("Otis"));
      yield* page.click("I’m going");

      yield* page.expect(alert).toHaveText(message);
      yield* page.expect(Locator.attr("aria-pressed", "false")).toExist();

      api.refusal = Option.none();
      yield* page.click("I’m going");
      yield* page.expect(going).toExist();
      expect(api.writes[1]).toContain(JSON.stringify([wren.id]));
    }),
  );
});

it("keeps a Visit that finishes saving after its sheet is closed", () => {
  const api = parkApi({ guests: [wren], after: [eventAt(sevenPm, [{ user: you, guests: [wren] }])] });
  const saved = Deferred.makeUnsafe();
  api.saved = Deferred.await(saved);

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(join);
      yield* page.click("I’m going");
      yield* page.click(Locator.attr("aria-label", "Close"));
      yield* page.expect(sheet).toHaveCount(0);

      yield* Deferred.succeed(saved, undefined);
      yield* page.expect(going).toExist();
      yield* page.expect(sheet).toHaveCount(0);
    }),
  );
});

it("offers Join only for slots that haven't passed", () => {
  parkApi({ guests: [wren] });

  return run(
    Option.none(),
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("aria-label", /^Join, /)).toHaveCount(12);
      yield* page.expect(Locator.attr("aria-label", "Join, 6:00 pm")).toExist();
      yield* page.expect(Locator.attr("aria-label", "Join, 5:30 pm")).toHaveCount(0);
    }),
  );
});

const upcomingAt = (event: ReturnType<typeof eventAt>) => {
  const visit = {
    id: Option.getOrThrow(Array.head(event.visits)).visitId,
    eventId: event.id,
    userId: robin.id,
    guestIds: [wren.id],
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
    event: { ...event, location: griggsPark },
  };
  return Effect.sync(() => Response.json([visit]));
};

it("keeps Upcoming on a failed refresh but clears it when the session expires", () => {
  const event = eventAt(sevenPm, [{ user: you, guests: [wren] }]);
  const api = parkApi({ guests: [wren], events: [event] });
  api.upcoming = upcomingAt(event);

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;
      const attendance = Locator.text("Wren is going");
      yield* router.push(Routes.Dashboard());
      yield* page.expect(attendance).toExist();

      api.upcoming = Effect.sync(() => new Response(null, { status: 503 }));
      yield* TestClock.adjust("1 minute");
      yield* page.expect(attendance).toExist();
      yield* page.expect(Locator.text("Loading upcoming visits…")).toHaveCount(0);

      api.upcoming = Effect.sync(() => Response.json({ _tag: "Unauthorized" }, { status: 401 }));
      yield* TestClock.adjust("1 minute");
      yield* page.expect(Locator.text("Sign in again to see your visits.")).toExist();
      yield* page.expect(attendance).toHaveCount(0);
    }),
  );
});

it.each([
  { outcome: "success", refusal: Option.none<Refusal>(), settled: join, expected: "No visits coming up" },
  { outcome: "failure", refusal: Option.some({ status: 500 }), settled: alert, expected: "Wren is going" },
])("shows cached Visits after cancellation $outcome while Home refreshes", ({ refusal, settled, expected }) => {
  const event = eventAt(sevenPm, [{ user: you, guests: [wren] }]);
  const api = parkApi({ guests: [wren], events: [event] });
  api.upcoming = upcomingAt(event);
  api.refusal = refusal;

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;
      const attendance = Locator.text("Wren is going");
      yield* router.push(Routes.Dashboard());
      yield* page.expect(attendance).toExist();
      api.upcoming = Effect.never;

      yield* router.push(Routes.Location({ params: { id: griggsPark.id } }));
      yield* page.click(going);
      yield* page.click("Cancel visit");
      yield* page.expect(settled).toExist();

      yield* router.push(Routes.Dashboard());
      yield* page.expect(Locator.text(expected)).toExist();
    }),
  );
});

it.each([
  { outcome: "success", refusal: Option.none<Refusal>(), settled: going, count: 1, expected: /7:00 pm.*Wren is going.*8:00 pm/ },
  { outcome: "failure", refusal: Option.some({ status: 500 }), settled: alert, count: 0, expected: /8:00 pm/ },
])("shows cached Visits in order after scheduling $outcome while Home refreshes", ({ refusal, settled, count, expected }) => {
  const event = eventAt(sevenPm, [{ user: you, guests: [wren] }]);
  const api = parkApi({ guests: [wren], after: [event] });
  api.upcoming = upcomingAt(eventAt("2026-12-19T01:00:00.000Z", [{ user: you, guests: [wren] }]));
  api.refusal = refusal;

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;
      yield* router.push(Routes.Dashboard());
      yield* page.expect(Locator.text("8:00 pm")).toExist();
      const refresh = Deferred.makeUnsafe<Response>();
      api.upcoming = Deferred.await(refresh);

      yield* router.push(Routes.Location({ params: { id: griggsPark.id } }));
      yield* page.click(join);
      yield* page.click("I’m going");
      yield* page.expect(settled).toExist();

      yield* router.push(Routes.Dashboard());
      yield* page.expect(Locator.attr("aria-labelledby", "home-upcoming")).toHaveText(expected);
      yield* page.expect(Locator.text("7:00 pm")).toHaveCount(count);

      const response = yield* Option.match(refusal, {
        onNone: () => upcomingAt(event),
        onSome: () => Effect.succeed(Response.json([])),
      });
      yield* Deferred.succeed(refresh, response);
      yield* page.expect(Locator.text("8:00 pm")).toHaveCount(0);
      yield* page.expect(Locator.text("7:00 pm")).toHaveCount(count);
    }),
  );
});

it("removes a newly scheduled Visit cancelled before Home has refreshed", () => {
  const api = parkApi({ guests: [wren], after: [eventAt(sevenPm, [{ user: you, guests: [wren] }])] });

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;
      const empty = Locator.text("No visits coming up");
      yield* router.push(Routes.Dashboard());
      yield* page.expect(empty).toExist();
      api.upcoming = Effect.never;

      yield* router.push(Routes.Location({ params: { id: griggsPark.id } }));
      yield* page.click(join);
      yield* page.click("I’m going");
      yield* page.expect(going).toExist();

      api.after = [];
      yield* page.click(going);
      yield* page.click("Cancel visit");
      yield* page.expect(join).toExist();
      yield* router.push(Routes.Dashboard());
      yield* page.expect(empty).toExist();
    }),
  );
});

it("rechecks the session on a 401 when scheduling a Visit and keeps the public schedule open", () => {
  const api = parkApi({ guests: [wren] });
  let signedOut = false;

  api.refusal = Option.some({ status: 401, body: { _tag: "Unauthorized" } });
  api.saved = Effect.sync(() => {
    signedOut = true;
  });

  return Effect.gen(function* () {
    yield* TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe(now)));
    const page = yield* mount();
    yield* page.click(join);
    yield* page.click("I’m going");

    yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();
    yield* page.expect(sheet).toHaveCount(0);
    yield* page.expect(Locator.text("Griggs Park")).toExist();
  }).pipe(
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), TestApiClientLayer),
      Router.memory({ routes: Routes, history: Router.memoryHistory(park) }),
      fakeAuth(() => Effect.sync(() => (signedOut ? Option.none() : Option.some(robin)))),
    ]),
    Effect.runPromise,
  );
});

it("closes the previous User's VisitSheet and updates slot ownership on cross-tab switch", () => {
  const sam: User = { id: samId, email: "sam@example.com", name: "Sam" };
  const changes = fakeAuthChanges();
  parkApi({ guests: [wren], events: [eventAt(sevenPm, [{ user: you, guests: [wren] }])] });
  let current: Option.Option<User> = Option.some(robin);

  return Effect.gen(function* () {
    yield* TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe(now)));
    const page = yield* mount();
    yield* page.expect(going).toExist();
    yield* page.click(going);
    yield* page.expect(sheet).toHaveText(/You’re going at 7:00 pm/);

    current = Option.some(sam);
    changes.notify();
    yield* page.expect(Locator.attr("aria-label", "Sam, profile menu")).toExist();
    yield* page.expect(sheet).toHaveCount(0);
    yield* page.expect(going).toHaveCount(0);
    yield* page.expect(join).toExist();
  }).pipe(
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), TestApiClientLayer, changes.layer),
      Router.memory({ routes: Routes, history: Router.memoryHistory(park) }),
      fakeAuth(() => Effect.sync(() => current)),
    ]),
    Effect.runPromise,
  );
});
