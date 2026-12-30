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
import { eventAt, griggsPark, guestNamed, locationResponse, robinId } from "./api.js";
import { fakeAuth } from "./auth.js";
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

/** The parts of the API the park page uses, keeping what it is sent. */
const parkApi = (guests: (typeof wren)[], events: ReturnType<typeof eventAt>[] = []) => {
  const api = { guests, events, writes: [] as string[], refusal: Option.none<Refusal>(), saved: Promise.resolve<unknown>(undefined) };

  const write = async (request: Request, path: string) => {
    const body: unknown = request.method === "DELETE" ? undefined : await request.json();
    api.writes.push([request.method, path, ...(body === undefined ? [] : [JSON.stringify(body)])].join(" "));

    await api.saved;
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
      const guest = guestNamed((body as { readonly name: string }).name);
      api.guests = [...api.guests, guest];
      return Response.json(guest, { status: 201 });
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
    if (url.pathname.endsWith("/events")) return Promise.resolve(Response.json(api.events));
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
      yield* page.expect(Locator.className("who-list")).toHaveText(/Otis.*Yours.*Birdie.*Maya R\./);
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

it("asks for a first dog, then returns to the same time", () => {
  parkApi([]);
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

it("keeps a Visit that finishes saving after its sheet is closed", () => {
  const api = parkApi([wren]);
  const saved = Promise.withResolvers<undefined>();
  api.saved = saved.promise;

  return run(
    Option.some(robin),
    Effect.fnUntraced(function* (page) {
      yield* page.click(join);
      yield* page.click("I’m going");
      yield* page.click(Locator.attr("aria-label", "Close"));
      yield* page.expect(sheet).toHaveCount(0);

      saved.resolve(undefined);
      yield* page.expect(going).toExist();
      yield* page.expect(sheet).toHaveCount(0);
    }),
  );
});

it("offers Join only for slots that haven't passed", () => {
  parkApi([wren]);

  return run(
    Option.none(),
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("aria-label", /^Join, /)).toHaveCount(12);
      yield* page.expect(Locator.attr("aria-label", "Join, 6:00 pm")).toExist();
      yield* page.expect(Locator.attr("aria-label", "Join, 5:30 pm")).toHaveCount(0);
    }),
  );
});
