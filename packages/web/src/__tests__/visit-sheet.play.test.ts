import type { Guest } from "@pawtiful/core/modules/guests/contract/schema";
import { Array, DateTime, Effect, Layer, Option } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer } from "../lib/api/layer.js";
import type { User } from "../lib/auth/schema.js";
import { Routes } from "../routes/index.js";
import { eventAt, griggsPark, locationResponse } from "./api.js";
import { fakeAuth, robin } from "./auth.js";

const now = "2026-12-18T18:14:00-05:00";
const sevenPm = "2026-12-19T00:00:00.000Z";

const you = { id: robin.id, displayName: "Robin", photo: null };
const maya = { id: crypto.randomUUID(), displayName: "Maya R.", photo: null };

const dog = (name: string): typeof Guest.Encoded => ({
  id: crypto.randomUUID(),
  userId: robin.id,
  name,
  photo: `https://example.com/${name}.jpg`,
  archivedAt: null,
  createdAt: now,
  updatedAt: now,
});
const wren = dog("Wren");
const otis = dog("Otis");
const birdie = dog("Birdie");

type Refusal = { readonly status: number; readonly body?: object };

/** The parts of the API the park page uses, keeping what it is sent. */
const parkApi = (guests: (typeof wren)[], events: ReturnType<typeof eventAt>[] = []) => {
  const api = { guests, events, writes: [] as string[], refusal: Option.none<Refusal>() };

  const write = async (request: Request, path: string) => {
    const body: unknown = request.method === "DELETE" ? undefined : await request.json();
    api.writes.push([request.method, path, ...(body === undefined ? [] : [JSON.stringify(body)])].join(" "));

    if (Option.isSome(api.refusal)) {
      return Response.json(api.refusal.value.body ?? {}, { status: api.refusal.value.status });
    }
    if (request.method === "DELETE") {
      api.events = Array.map(api.events, (event) => ({
        ...event,
        visits: Array.filter(event.visits, ({ visitId }) => !path.endsWith(visitId)),
      }));
      return new Response(null, { status: 204 });
    }
    if (path === "/api/guests") {
      const guest = dog((body as { readonly name: string }).name);
      api.guests = [...api.guests, guest];
      return Response.json(guest, { status: 201 });
    }

    if (request.method === "PATCH") {
      const change = body as { readonly startsAt?: string; readonly guestIds?: readonly string[] };
      const [event] = Array.filter(api.events, ({ visits }) => visits.some(({ visitId }) => path.endsWith(visitId)));
      const current = event?.visits.find(({ visitId }) => path.endsWith(visitId));
      if (event === undefined || current === undefined) return Response.json({}, { status: 404 });

      const { guestIds = current.guests.map(({ id }) => id), startsAt = event.startsAt } = change;
      const others = Array.filter(event.visits, (visit) => visit !== current);
      const moved = { ...current, guests: Array.filter(api.guests, ({ id }) => guestIds.includes(id)) };
      api.events = [
        { ...event, visits: startsAt === event.startsAt ? [...others, moved] : others },
        ...(startsAt === event.startsAt ? [] : [eventAt(startsAt, [moved])]),
      ];

      return Response.json({
        id: current.visitId, userId: robin.id, eventId: event.id, guestIds, createdAt: now, updatedAt: now,
      });
    }

    const { startsAt, guestIds } = body as { readonly startsAt: string; readonly guestIds: readonly string[] };
    const visit = { user: you, guests: Array.filter(api.guests, ({ id }) => guestIds.includes(id)) };
    const existing = Array.findFirst(api.events, (event) => event.startsAt === startsAt);
    const event = eventAt(startsAt, [...Option.match(existing, { onNone: () => [], onSome: ({ visits }) => visits }), visit]);
    api.events = [...Array.filter(api.events, (other) => other.startsAt !== startsAt), event];

    return Response.json(
      { id: event.visits.at(-1)?.visitId, userId: robin.id, eventId: event.id, guestIds, createdAt: now, updatedAt: now },
      { status: 201 },
    );
  };

  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => {
    const request = new Request(url, options);
    if (request.method !== "GET") return write(request, url.pathname);
    if (url.pathname === "/api/guests") return Promise.resolve(Response.json(api.guests));
    if (url.pathname.endsWith("/events")) {
      const from = url.searchParams.get("from") ?? "";
      const to = url.searchParams.get("to") ?? "";
      return Promise.resolve(
        Response.json(Array.filter(api.events, ({ startsAt }) => startsAt >= from && startsAt < to)),
      );
    }
    return Promise.resolve(locationResponse(url, [griggsPark]));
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
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), ApiClientLayer),
      Router.memory({ routes: Routes, history }),
      fakeAuth((action) =>
        Effect.sync(() => {
          if (action._tag === "SignIn") current = Option.some(robin);
          return current;
        }),
      ),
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
const join = Locator.attr("aria-label", "Join, 7:00 pm");
const going = Locator.attr("aria-label", "Going, 7:00 pm");
const who = Locator.attr("aria-label", "See who is going at 7:00 pm");
const sheet = Locator.className("sheet");
const chips = Locator.className("chip");
const alert = Locator.attr("role", "alert");

it("schedules a Visit with every dog, and shows them on the schedule", () => {
  const api = parkApi([wren, otis]);

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(join);
      yield* page.expect(sheet).toHaveText(/Visit at 7:00 pm.*Today, Friday, December 18 at Griggs Park/);
      yield* page.expect(chips).toHaveCount(2);
      yield* page.click("I’m going");

      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(going).toExist();
      expect(api.writes).toEqual([
        `POST /api/visits ${JSON.stringify({ locationId: griggsPark.id, startsAt: sevenPm, guestIds: [wren.id, otis.id] })}`,
      ]);

      yield* page.click(who);
      yield* page.expect(Locator.className("who-list")).toHaveText(/Wren.*You.*Otis.*You/);
    }),
  );
});

it("holds the sheet's place while your dogs load", () => {
  const dogs = Promise.withResolvers<Response>();
  parkApi([wren]);
  const answer = globalThis.fetch;
  vi.stubGlobal("fetch", (url: URL, options: RequestInit) =>
    url.pathname === "/api/guests" ? dogs.promise : answer(url, options),
  );

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(join);
      yield* page.expect(Locator.text("Loading your dogs…")).toExist();
      yield* page.expect(Locator.className("session-loading")).toHaveCount(0);

      dogs.resolve(Response.json([wren]));
      yield* page.expect(chips).toHaveText("Wren");
      yield* page.expect(Locator.text("Loading your dogs…")).toHaveCount(0);
    }),
  );
});

it("joins other dogs with only the ones chosen, and lists your own first", () => {
  const api = parkApi([wren, otis], [eventAt(sevenPm, [{ user: maya, guests: [birdie] }])]);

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
      yield* page.expect(Locator.className("who-list")).toHaveText(/Otis.*You.*Birdie.*Maya R\./);
    }),
  );
});

it("cancels your Visit and leaves everyone else's", () => {
  const mine = { user: you, guests: [wren] };
  const event = eventAt(sevenPm, [{ user: maya, guests: [birdie] }, mine]);
  const api = parkApi([wren], [event]);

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

it("changes which dogs are coming", () => {
  const event = eventAt(sevenPm, [{ user: you, guests: [wren] }]);
  const api = parkApi([wren, otis], [event]);

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(going);
      yield* page.expect(Locator.attr("aria-pressed", "true")).toHaveText("Wren");
      yield* page.expect(Locator.text("Save dogs")).toHaveCount(0);

      yield* page.click(Locator.text("Wren"));
      yield* page.expect(Locator.attr("disabled", "")).toHaveText("Save dogs");
      yield* page.click(Locator.text("Otis"));
      yield* page.click("Save dogs");

      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(Locator.attr("alt", "Otis")).toExist();
      yield* page.expect(Locator.attr("alt", "Wren")).toHaveCount(0);
      expect(api.writes).toEqual([
        `PATCH /api/visits/${event.visits[0]?.visitId ?? ""} ${JSON.stringify({ guestIds: [otis.id] })}`,
      ]);
    }),
  );
});

it("moves your Visit to another day and time, and follows it there", () => {
  const event = eventAt(sevenPm, [{ user: you, guests: [wren] }]);
  const api = parkApi([wren], [event]);
  const time = Locator.attr("name", "time");
  const day = Locator.inside(Locator.className("time-form"), Locator.className("day-bar__label"));

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page, history) {
      yield* page.click(going);
      yield* page.click("Change time");
      yield* page.expect(day).toHaveText("Today Friday, December 18");
      yield* page.expect(time).toHaveText(/^6:00 pm6:30 pm7:00 pm/);

      yield* page.click(Locator.inside(Locator.className("time-form"), Locator.attr("aria-label", "Next day")));
      yield* page.expect(day).toHaveText("Tomorrow Saturday, December 19");
      yield* page.fire(time, "change", { value: "2026-12-19T15:30:00.000Z" });
      yield* page.fire(Locator.className("time-form"), "submit");

      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(Locator.attr("aria-label", "Going, 10:30 am")).toExist();
      expect(history.entries()).toEqual([`${park}?day=2026-12-19`]);
      expect(api.writes).toEqual([
        `PATCH /api/visits/${event.visits[0]?.visitId ?? ""} ${JSON.stringify({
          locationId: griggsPark.id,
          startsAt: "2026-12-19T15:30:00.000Z",
        })}`,
      ]);
    }),
  );
});

it("keeps the Visit where it is when the new time is refused", () => {
  const api = parkApi([wren], [eventAt(sevenPm, [{ user: you, guests: [wren] }])]);
  api.refusal = Option.some({
    status: 409,
    body: { _tag: "VisitAlreadyExists", userId: robin.id, eventId: crypto.randomUUID() },
  });

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(going);
      yield* page.click("Change time");
      yield* page.expect(Locator.attr("disabled", "")).toExist();
      yield* page.fire(Locator.attr("name", "time"), "change", { value: "2026-12-19T01:00:00.000Z" });
      yield* page.fire(Locator.className("time-form"), "submit");
      yield* page.expect(alert).toHaveText("You’re already going at this time.");

      yield* page.click("Back");
      yield* page.expect(alert).toHaveCount(0);
      yield* page.expect(sheet).toHaveText(/You’re going at 7:00 pm/);
    }),
  );
});

it("asks for a first dog, then returns to the same time", () => {
  parkApi([]);
  vi.stubGlobal("createImageBitmap", () => Promise.resolve({ width: 1, height: 1, close: () => undefined }));
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => ({ fillRect: () => undefined, drawImage: () => undefined });
      convertToBlob = () => Promise.resolve(new Blob(["small"], { type: "image/jpeg" }));
    },
  );

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(join);
      yield* page.expect(sheet).toHaveText(/Add your dog.*Then choose who’s coming at 7:00 pm\./);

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
  parkApi([wren]);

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

it("forgets the chosen time when a visitor closes sign-in", () => {
  parkApi([wren]);

  return run(
    Option.none(),
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;

      yield* page.click(join);
      yield* page.expect(Locator.attr("name", "password")).toExist();
      yield* router.back;
      yield* page.expect(Locator.attr("name", "password")).toHaveCount(0);

      yield* router.push(Routes.SignIn());
      yield* page.fire(Locator.attr("name", "email"), "input", { value: robin.email });
      yield* page.fire(Locator.attr("name", "password"), "input", { value: "test-password" });
      yield* page.fire(Locator.tag("form"), "submit");

      yield* page.expect(Locator.attr("aria-label", "Robin, profile menu")).toExist();
      yield* page.expect(sheet).toHaveCount(0);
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
  const api = parkApi([wren, otis]);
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
