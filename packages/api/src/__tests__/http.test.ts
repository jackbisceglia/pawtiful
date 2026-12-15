import { expect, layer } from "@effect/vitest";
import { floorToQuarterHour } from "@pawtiful/core/lib/schema";
import { Guest } from "@pawtiful/core/modules/guests/contract/schema";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import {
  GRIGGS_PARK,
  seedLocations,
} from "@pawtiful/core/modules/locations/impl/seed";
import {
  EventWithVisits,
  Visit,
} from "@pawtiful/core/modules/visits/contract/schema";
import { DateTime, Effect, Layer, Schema } from "effect";

import { DomainLayer } from "../services.js";
import {
  makeTestClientLayer,
  send,
  signUp,
  TestBaseLayer,
  WEB_ORIGIN,
} from "./client.js";

const TestLayer = makeTestClientLayer(DomainLayer).pipe(
  Layer.merge(
    Layer.effectDiscard(seedLocations).pipe(Layer.provide(LocationsLayer)),
  ),
  Layer.provideMerge(TestBaseLayer),
);

const photo = "https://example.com/dog.jpg";
const decodeGuest = Schema.decodeUnknownEffect(Guest);
const decodeVisit = Schema.decodeUnknownEffect(Visit);
const decodeSchedule = Schema.decodeUnknownEffect(
  Schema.Array(EventWithVisits),
);

const createGuest = Effect.fn(function* (cookie: string, name: string) {
  const response = yield* send("POST", "/api/guests", {
    cookie,
    body: { name, photo },
  });
  expect(response.status).toBe(201);
  return yield* decodeGuest(response.body);
});

/** A quarter-hour slot `days` days from now, as an ISO string. */
const slot = Effect.fn(function* (days: number) {
  const now = floorToQuarterHour(yield* DateTime.now);
  return DateTime.formatIso(DateTime.add(now, { days }));
});

layer(TestLayer, { timeout: "60 seconds", excludeTestServices: true })(
  "HTTP API",
  (it) => {
    it.effect("serves health and credentialed CORS with no-store", () =>
      Effect.gen(function* () {
        const health = yield* send("GET", "/api/health");
        expect(health.status).toBe(200);
        expect(health.body).toEqual({ ok: true, service: "api" });

        const unauthorized = yield* send("GET", "/api/user");
        expect(unauthorized.status).toBe(401);

        for (const response of [health, unauthorized]) {
          expect(response.headers.get("cache-control")).toBe("no-store");
          expect(response.headers.get("access-control-allow-origin")).toBe(
            WEB_ORIGIN,
          );
          expect(response.headers.get("access-control-allow-credentials")).toBe(
            "true",
          );
        }

        const missing = yield* send("GET", "/api/missing");
        expect(missing.status).toBe(404);
        expect(missing.headers.get("cache-control")).toBe("no-store");
      }),
    );

    it.effect("forwards password signup and sign-in to Better Auth", () =>
      Effect.gen(function* () {
        const cookie = yield* signUp("Auth@example.com", " Alice ");

        const session = yield* send("GET", "/api/auth/get-session", {
          cookie,
        });
        expect(session.status).toBe(200);
        expect(session.headers.get("cache-control")).toBe("no-store");
        expect(session.body).toMatchObject({
          user: { email: "auth@example.com", name: "Alice" },
        });

        const signIn = yield* send("POST", "/api/auth/sign-in/email", {
          body: { email: "auth@example.com", password: "test-password" },
        });
        expect(signIn.status).toBe(200);
        expect(signIn.headers.getSetCookie().length).toBeGreaterThan(0);

        const wrongPassword = yield* send("POST", "/api/auth/sign-in/email", {
          body: { email: "auth@example.com", password: "wrong-password" },
        });
        expect(wrongPassword.status).toBe(401);
      }),
    );

    it.effect("requires a session for private routes", () =>
      Effect.gen(function* () {
        for (const [method, path] of [
          ["GET", "/api/user"],
          ["DELETE", "/api/user"],
          ["GET", "/api/guests"],
          ["GET", "/api/visits"],
          ["POST", "/api/visits"],
        ] as const) {
          const response = yield* send(method, path, {
            cookie: "better-auth.session_token=forged",
          });
          expect(response.status, `${method} ${path}`).toBe(401);
        }
      }),
    );

    it.effect("reads and updates the current User profile", () =>
      Effect.gen(function* () {
        const cookie = yield* signUp("profile@example.com", "Alice");

        const user = yield* send("GET", "/api/user", { cookie });
        expect(user.status).toBe(200);
        expect(user.body).toMatchObject({
          email: "profile@example.com",
          displayName: "Alice",
          photo: null,
        });

        const updated = yield* send("PATCH", "/api/user", {
          cookie,
          body: { displayName: " Bob ", photo },
        });
        expect(updated.status).toBe(200);
        expect(updated.body).toMatchObject({ displayName: "Bob", photo });

        const cleared = yield* send("PATCH", "/api/user", {
          cookie,
          body: { photo: null },
        });
        expect(cleared.body).toMatchObject({ displayName: "Bob", photo: null });

        for (const body of [
          {},
          { email: "other@example.com" },
          { displayName: "   " },
        ]) {
          const rejected = yield* send("PATCH", "/api/user", { cookie, body });
          expect(rejected.status, JSON.stringify(body)).toBe(400);
          expect(rejected.headers.get("cache-control")).toBe("no-store");
        }
      }),
    );

    it.effect("creates, lists, updates and archives owned Guests", () =>
      Effect.gen(function* () {
        const cookie = yield* signUp("guests@example.com", "Alice");
        const other = yield* signUp("guests-other@example.com", "Alice");
        const william = yield* createGuest(cookie, " William ");
        expect(william.name).toBe("William");

        const active = yield* send("GET", "/api/guests", { cookie });
        expect(active.status).toBe(200);
        expect(active.body).toMatchObject([{ id: william.id }]);

        const renamed = yield* send("PATCH", `/api/guests/${william.id}`, {
          cookie,
          body: { name: "Will" },
        });
        expect(renamed.status).toBe(200);
        expect(renamed.body).toMatchObject({ name: "Will" });

        const empty = yield* send("PATCH", `/api/guests/${william.id}`, {
          cookie,
          body: {},
        });
        expect(empty.status).toBe(400);

        const noPhoto = yield* send("POST", "/api/guests", {
          cookie,
          body: { name: "Birdie" },
        });
        expect(noPhoto.status).toBe(400);

        for (const [method, body] of [
          ["PATCH", { name: "Stolen" }],
          ["DELETE", undefined],
        ] as const) {
          const foreign = yield* send(method, `/api/guests/${william.id}`, {
            cookie: other,
            body,
          });
          expect(foreign.status).toBe(404);
          expect(foreign.body).toMatchObject({ _tag: "GuestNotFound" });
        }

        const archived = yield* send("DELETE", `/api/guests/${william.id}`, {
          cookie,
        });
        expect(archived.status).toBe(200);
        expect((yield* decodeGuest(archived.body)).archivedAt).not.toBeNull();

        expect((yield* send("GET", "/api/guests", { cookie })).body).toEqual(
          [],
        );
        expect(
          (yield* send("GET", "/api/guests?status=archived", { cookie })).body,
        ).toMatchObject([{ id: william.id }]);
        expect(
          (yield* send("GET", "/api/guests?status=deleted", { cookie })).status,
        ).toBe(400);

        const editArchived = yield* send("PATCH", `/api/guests/${william.id}`, {
          cookie,
          body: { name: "Again" },
        });
        expect(editArchived.status).toBe(409);
        expect(editArchived.body).toMatchObject({ _tag: "GuestArchived" });

        const missing = yield* send(
          "DELETE",
          "/api/guests/00000000-0000-4000-8000-000000000000",
          { cookie },
        );
        expect(missing.status).toBe(404);
        expect(
          (yield* send("DELETE", "/api/guests/not-a-uuid", { cookie })).status,
        ).toBe(400);
      }),
    );

    it.effect("rejects an eleventh active Guest", () =>
      Effect.gen(function* () {
        const cookie = yield* signUp("limit@example.com", "Alice");
        for (let index = 0; index < 10; index++) {
          yield* createGuest(cookie, `Guest ${String(index)}`);
        }

        const response = yield* send("POST", "/api/guests", {
          cookie,
          body: { name: "Eleventh", photo },
        });
        expect(response.status).toBe(409);
        expect(response.body).toEqual({ _tag: "GuestLimitReached", limit: 10 });
      }),
    );

    it.effect("serves public Locations and schedules", () =>
      Effect.gen(function* () {
        const list = yield* send("GET", "/api/locations");
        expect(list.status).toBe(200);
        expect(list.body).toMatchObject([{ id: GRIGGS_PARK.id }]);

        const park = yield* send("GET", `/api/locations/${GRIGGS_PARK.id}`);
        expect(park.body).toMatchObject({ title: "Griggs Park" });

        const missing = yield* send("GET", "/api/locations/missing-park");
        expect(missing.status).toBe(404);
        expect(missing.body).toEqual({
          _tag: "LocationNotFound",
          locationId: "missing-park",
        });

        expect((yield* send("GET", "/api/locations/short")).status).toBe(400);

        const events = `/api/locations/${GRIGGS_PARK.id}/events`;
        for (const query of [
          "",
          "?from=2026-12-01T00:00:00.000Z",
          "?from=2026-12-02T00:00:00.000Z&to=2026-12-01T00:00:00.000Z",
          "?from=2026-01-01T00:00:00.000Z&to=2026-03-01T00:00:00.000Z",
          "?from=yesterday&to=today",
        ]) {
          const response = yield* send("GET", `${events}${query}`);
          expect(response.status, query).toBe(400);
        }

        const empty = yield* send(
          "GET",
          `${events}?from=2026-12-01T00:00:00.000Z&to=2026-12-02T00:00:00.000Z`,
        );
        expect(empty.status).toBe(200);
        expect(empty.body).toEqual([]);
      }),
    );

    it.effect("schedules, joins, edits and cancels Visits", () =>
      Effect.gen(function* () {
        const owner = yield* signUp("visits@example.com", "Olivia");
        const friend = yield* signUp("visits-friend@example.com", "Frank");
        const william = yield* createGuest(owner, "William");
        const rex = yield* createGuest(owner, "Rex");
        const birdie = yield* createGuest(friend, "Birdie");
        const startsAt = yield* slot(1);
        const laterAt = yield* slot(2);

        const scheduled = yield* send("POST", "/api/visits", {
          cookie: owner,
          body: {
            locationId: GRIGGS_PARK.id,
            startsAt,
            guestIds: [william.id],
          },
        });
        expect(scheduled.status).toBe(201);
        const visit = yield* decodeVisit(scheduled.body);

        const duplicate = yield* send("POST", "/api/visits", {
          cookie: owner,
          body: { eventId: visit.eventId, guestIds: [rex.id] },
        });
        expect(duplicate.status).toBe(409);
        expect(duplicate.body).toMatchObject({ _tag: "VisitAlreadyExists" });

        const joined = yield* send("POST", "/api/visits", {
          cookie: friend,
          body: { eventId: visit.eventId, guestIds: [birdie.id] },
        });
        expect(joined.status).toBe(201);
        expect(yield* decodeVisit(joined.body)).toMatchObject({
          eventId: visit.eventId,
        });

        const from = new Date(Date.parse(startsAt) - 60 * 60 * 1000);
        const schedule = yield* send(
          "GET",
          `/api/locations/${GRIGGS_PARK.id}/events?from=${from.toISOString()}&to=${laterAt}`,
        );
        expect(schedule.status).toBe(200);
        expect(JSON.stringify(schedule.body)).not.toContain("@example.com");
        const [event] = yield* decodeSchedule(schedule.body);
        expect(
          event?.visits.map((attendee) => attendee.user.displayName),
        ).toEqual(["Olivia", "Frank"]);
        expect(event?.visits[1]?.guests.map((guest) => guest.name)).toEqual([
          "Birdie",
        ]);

        const upcoming = yield* send("GET", "/api/visits", { cookie: owner });
        expect(upcoming.status).toBe(200);
        expect(upcoming.body).toMatchObject([
          { id: visit.id, event: { location: { id: GRIGGS_PARK.id } } },
        ]);

        const detail = yield* send("GET", `/api/visits/${visit.id}`, {
          cookie: owner,
        });
        expect(detail.status).toBe(200);
        expect(detail.body).toMatchObject({ id: visit.id });

        const foreign = yield* send("GET", `/api/visits/${visit.id}`, {
          cookie: friend,
        });
        expect(foreign.status).toBe(404);
        expect(foreign.body).toEqual({
          _tag: "VisitNotFound",
          visitId: visit.id,
        });

        const guests = yield* send("PATCH", `/api/visits/${visit.id}`, {
          cookie: owner,
          body: { guestIds: [william.id, rex.id] },
        });
        expect(guests.status).toBe(200);
        expect((yield* decodeVisit(guests.body)).guestIds).toHaveLength(2);

        const moved = yield* send("PATCH", `/api/visits/${visit.id}`, {
          cookie: owner,
          body: { locationId: GRIGGS_PARK.id, startsAt: laterAt },
        });
        expect(moved.status).toBe(200);
        expect((yield* decodeVisit(moved.body)).eventId).not.toBe(
          visit.eventId,
        );

        const cancelled = yield* send("DELETE", `/api/visits/${visit.id}`, {
          cookie: owner,
        });
        expect(cancelled.status).toBe(204);
        expect(cancelled.body).toBeUndefined();
        expect(cancelled.headers.get("cache-control")).toBe("no-store");

        const again = yield* send("DELETE", `/api/visits/${visit.id}`, {
          cookie: owner,
        });
        expect(again.status).toBe(404);
      }),
    );

    it.effect("rejects malformed, mixed and invalid Visit requests", () =>
      Effect.gen(function* () {
        const cookie = yield* signUp("visit-errors@example.com", "Alice");
        const other = yield* signUp("visit-errors-other@example.com", "Alice");
        const william = yield* createGuest(cookie, "William");
        const stranger = yield* createGuest(other, "Stranger");
        const startsAt = yield* slot(1);
        const pastAt = yield* slot(-1);
        const schedule = {
          locationId: GRIGGS_PARK.id,
          startsAt,
          guestIds: [william.id],
        };

        const expectStatus = Effect.fn(function* (
          method: "POST" | "PATCH",
          path: string,
          body: unknown,
          status: number,
          tag?: string,
        ) {
          const response = yield* send(method, path, { cookie, body });
          expect(response.status, JSON.stringify(body)).toBe(status);
          if (tag !== undefined) {
            expect(response.body).toMatchObject({ _tag: tag });
          }
        });

        for (const body of [
          {},
          { ...schedule, eventId: "00000000-0000-4000-8000-000000000000" },
          { ...schedule, guestIds: [] },
          { ...schedule, guestIds: [william.id, william.id] },
          { ...schedule, startsAt: "2026-12-05T17:07:00.000Z" },
          { locationId: GRIGGS_PARK.id, guestIds: [william.id] },
        ]) {
          yield* expectStatus("POST", "/api/visits", body, 400);
        }

        yield* expectStatus(
          "POST",
          "/api/visits",
          { ...schedule, startsAt: pastAt },
          422,
          "VisitAlreadyPassed",
        );
        yield* expectStatus(
          "POST",
          "/api/visits",
          { ...schedule, guestIds: [stranger.id] },
          422,
          "VisitGuestsInvalid",
        );
        yield* expectStatus(
          "POST",
          "/api/visits",
          { ...schedule, locationId: "missing-park" },
          404,
          "LocationNotFound",
        );
        yield* expectStatus(
          "POST",
          "/api/visits",
          {
            eventId: "00000000-0000-4000-8000-000000000000",
            guestIds: [william.id],
          },
          404,
          "EventNotFound",
        );

        const created = yield* send("POST", "/api/visits", {
          cookie,
          body: schedule,
        });
        const visit = yield* decodeVisit(created.body);
        const path = `/api/visits/${visit.id}`;

        for (const body of [
          {},
          { guestIds: [william.id], locationId: GRIGGS_PARK.id, startsAt },
          { locationId: GRIGGS_PARK.id },
          { startsAt },
        ]) {
          yield* expectStatus("PATCH", path, body, 400);
        }

        yield* expectStatus(
          "PATCH",
          path,
          { guestIds: [stranger.id] },
          422,
          "VisitGuestsInvalid",
        );
        yield* expectStatus(
          "PATCH",
          path,
          { locationId: GRIGGS_PARK.id, startsAt: pastAt },
          422,
          "VisitAlreadyPassed",
        );
        yield* expectStatus(
          "PATCH",
          "/api/visits/00000000-0000-4000-8000-000000000000",
          { guestIds: [william.id] },
          404,
          "VisitNotFound",
        );
      }),
    );

    it.effect("permanently deletes the account and its Visits", () =>
      Effect.gen(function* () {
        const cookie = yield* signUp("delete@example.com", "Alice");
        const william = yield* createGuest(cookie, "William");
        const startsAt = yield* slot(3);
        const created = yield* send("POST", "/api/visits", {
          cookie,
          body: {
            locationId: GRIGGS_PARK.id,
            startsAt,
            guestIds: [william.id],
          },
        });
        expect(created.status).toBe(201);

        const removed = yield* send("DELETE", "/api/user", { cookie });
        expect(removed.status).toBe(204);
        expect(removed.headers.get("cache-control")).toBe("no-store");

        expect((yield* send("GET", "/api/user", { cookie })).status).toBe(401);

        const to = new Date(Date.parse(startsAt) + 60 * 60 * 1000);
        const schedule = yield* send(
          "GET",
          `/api/locations/${GRIGGS_PARK.id}/events?from=${startsAt}&to=${to.toISOString()}`,
        );
        expect(schedule.body).toEqual([]);

        const signUpAgain = yield* signUp("delete@example.com", "Alice");
        expect(signUpAgain).not.toBe("");
      }),
    );
  },
);
