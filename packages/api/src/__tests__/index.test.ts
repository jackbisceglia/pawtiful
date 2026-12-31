import { describe, expect, it } from "@effect/vitest";
import {
  authRateLimitsTable,
  authSessionsTable,
} from "@pawtiful/core/lib/database/definitions/schema";
import { Database } from "@pawtiful/core/lib/database/service";
import {
  DatabaseTest,
  DatabaseTestUrl,
} from "@pawtiful/core/lib/database/testing";
import { IdLayer } from "@pawtiful/core/lib/id/service";
import { exactOptional } from "@pawtiful/core/lib/utils";
import { SessionUserHeader } from "@pawtiful/core/modules/api/contract/middleware/session";
import { EventNotFound } from "@pawtiful/core/modules/events/contract/errors";
import {
  GuestArchived,
  GuestLimitReached,
  GuestNotFound,
} from "@pawtiful/core/modules/guests/contract/errors";
import {
  Guest,
  MAX_ACTIVE_GUESTS_PER_USER,
} from "@pawtiful/core/modules/guests/contract/schema";
import { Guests } from "@pawtiful/core/modules/guests/contract/service";
import { LocationNotFound } from "@pawtiful/core/modules/locations/contract/errors";
import type { LocationWithSchedule } from "@pawtiful/core/modules/locations/contract/schedule";
import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { UserNotFound } from "@pawtiful/core/modules/users/contract/errors";
import { User } from "@pawtiful/core/modules/users/contract/schema";
import { Users } from "@pawtiful/core/modules/users/contract/service";
import {
  VisitAlreadyExists,
  VisitAlreadyPassed,
  VisitGuestsInvalid,
  VisitNotFound,
} from "@pawtiful/core/modules/visits/contract/errors";
import {
  EventWithVisits,
  Visit,
  VisitWithEvent,
} from "@pawtiful/core/modules/visits/contract/schema";
import { Visits } from "@pawtiful/core/modules/visits/contract/service";
import { Platform } from "alchemy/Http";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { sql } from "drizzle-orm";
import { EffectDrizzleQueryError } from "drizzle-orm/effect-core";
import {
  ConfigProvider,
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  Schema,
  String,
} from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpRouter } from "effect/http";
import { onTestFinished, vi } from "vitest";

import { Auth, AuthRequestError, makeAuthInstance } from "../auth/auth.js";
import { HttpApiLayer } from "../index.js";

const WEB_ORIGIN = "https://web.example.com";
const SESSION_COOKIE = "better-auth.session_token=valid";
const USER_ID = "00000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "00000000-0000-4000-8000-000000000002";
const GUEST_ID_1 = "00000000-0000-4000-8000-000000000011";
const GUEST_ID_2 = "00000000-0000-4000-8000-000000000012";
const EVENT_ID = "00000000-0000-4000-8000-000000000021";
const VISIT_ID = "00000000-0000-4000-8000-000000000031";
const LOCATION_ID = "griggs-park1";
const SAMPLE_PHOTO = "https://cdn.pawtiful.example/dogs/william.jpg";
const SAMPLE_SLOT = "2026-12-05T22:00:00.000Z";
const SAMPLE_NOW = "2026-12-05T20:00:00.000Z";

type AuthSession = Effect.Success<ReturnType<Auth["Service"]["getSession"]>>;

const mockSession = (id: string) =>
  ({ user: { id } }) as unknown as AuthSession;

const sampleUser = Schema.decodeSync(User)({
  id: USER_ID,
  email: "jack@example.com",
  emailVerified: true,
  displayName: "Jack",
  photo: null,
  createdAt: SAMPLE_NOW,
  updatedAt: SAMPLE_NOW,
});

const sampleGuest = Schema.decodeSync(Guest)({
  id: GUEST_ID_1,
  userId: USER_ID,
  name: "William",
  photo: SAMPLE_PHOTO,
  archivedAt: null,
  createdAt: SAMPLE_NOW,
  updatedAt: SAMPLE_NOW,
});

const sampleLocation = Schema.decodeSync(Location)({
  id: LOCATION_ID,
  title: "Griggs Park",
  address: null,
  city: "Brookline",
  region: "MA",
  zip: "02446",
  country: "US",
  latitude: 42.3389,
  longitude: -71.1266,
  timezone: "America/New_York",
  createdAt: SAMPLE_NOW,
  updatedAt: SAMPLE_NOW,
});

const sampleVisit = Schema.decodeSync(Visit)({
  id: VISIT_ID,
  eventId: EVENT_ID,
  userId: USER_ID,
  guestIds: [GUEST_ID_1],
  createdAt: SAMPLE_NOW,
  updatedAt: SAMPLE_NOW,
});

const sampleVisitWithEvent = Schema.decodeSync(VisitWithEvent)({
  id: VISIT_ID,
  eventId: EVENT_ID,
  userId: USER_ID,
  guestIds: [GUEST_ID_1],
  createdAt: SAMPLE_NOW,
  updatedAt: SAMPLE_NOW,
  event: {
    id: EVENT_ID,
    _tag: "implicit",
    locationId: LOCATION_ID,
    startsAt: SAMPLE_SLOT,
    details: { _tag: "implicit" },
    createdAt: SAMPLE_NOW,
    updatedAt: SAMPLE_NOW,
    location: Schema.encodeSync(Location)(sampleLocation),
  },
});

const sampleEventWithVisits = Schema.decodeSync(EventWithVisits)({
  id: EVENT_ID,
  _tag: "implicit",
  locationId: LOCATION_ID,
  startsAt: SAMPLE_SLOT,
  details: { _tag: "implicit" },
  createdAt: SAMPLE_NOW,
  updatedAt: SAMPLE_NOW,
  visits: [
    {
      visitId: VISIT_ID,
      user: { id: USER_ID, displayName: "Jack", photo: null },
      guests: [{ id: GUEST_ID_1, name: "William", photo: SAMPLE_PHOTO }],
      createdAt: SAMPLE_NOW,
    },
  ],
});

const sampleLocationWithSchedule: LocationWithSchedule = {
  ...sampleLocation,
  schedule: [sampleEventWithVisits],
};

const testRuntimeContext = Context.make(RuntimeContext, {
  Type: "test",
  id: "test",
  env: {},
  get: () => Effect.die("Unexpected binding lookup"),
  set: () => Effect.die("Unexpected binding write"),
});

const makeFixture = (auth?: Auth["Service"]) => {
  const authHandler = vi.fn<(request: Request) => Promise<Response>>(() =>
    Promise.resolve(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "set-cookie": "better-auth.session_token=test; Path=/; HttpOnly",
        },
      }),
    ),
  );

  const handler: Auth["Service"]["handler"] = (request) =>
    Effect.tryPromise({
      try: () => authHandler(request),
      catch: (cause) => new AuthRequestError({ cause }),
    });

  const getSession = vi.fn<Auth["Service"]["getSession"]>((headers) =>
    Effect.succeed(
      headers.cookie === SESSION_COOKIE ? mockSession(USER_ID) : null,
    ),
  );

  const users = {
    get: vi.fn<Users["Service"]["get"]>(() => Effect.succeed(sampleUser)),
    update: vi.fn<Users["Service"]["update"]>(() => Effect.succeed(sampleUser)),
    remove: vi.fn<Users["Service"]["remove"]>(() => Effect.void),
  };

  const guests = {
    listActive: vi.fn<Guests["Service"]["listActive"]>(() =>
      Effect.succeed([sampleGuest]),
    ),
    listArchived: vi.fn<Guests["Service"]["listArchived"]>(() =>
      Effect.succeed([]),
    ),
    create: vi.fn<Guests["Service"]["create"]>(() =>
      Effect.succeed(sampleGuest),
    ),
    update: vi.fn<Guests["Service"]["update"]>(() =>
      Effect.succeed(sampleGuest),
    ),
    archive: vi.fn<Guests["Service"]["archive"]>(() =>
      Effect.succeed(sampleGuest),
    ),
  };

  const locationWithViewer = (viewerId: Option.Option<User["id"]>) => ({
    ...sampleLocation,
    viewer: Option.map(viewerId, (userId) => ({ userId, saved: true })),
  });

  const locations = {
    listSaved: vi.fn<Locations["Service"]["listSaved"]>(() =>
      Effect.succeed([sampleLocation]),
    ),
    save: vi.fn<Locations["Service"]["save"]>(() => Effect.void),
    unsave: vi.fn<Locations["Service"]["unsave"]>(() => Effect.void),
    list: vi.fn<Locations["Service"]["list"]>((viewerId) =>
      Effect.succeed([locationWithViewer(viewerId)]),
    ),
    get: vi.fn<Locations["Service"]["get"]>((_, viewerId) =>
      Effect.succeed(locationWithViewer(viewerId)),
    ),
    getWithSchedule: vi.fn<Locations["Service"]["getWithSchedule"]>(() =>
      Effect.succeed(sampleLocationWithSchedule),
    ),
  };

  const visits = {
    listUpcoming: vi.fn<Visits["Service"]["listUpcoming"]>(() =>
      Effect.succeed([sampleVisitWithEvent]),
    ),
    get: vi.fn<Visits["Service"]["get"]>(() => Effect.succeed(sampleVisit)),
    schedule: vi.fn<Visits["Service"]["schedule"]>(() =>
      Effect.succeed(sampleVisit),
    ),
    joinEvent: vi.fn<Visits["Service"]["joinEvent"]>(() =>
      Effect.succeed(sampleVisit),
    ),
    updateGuests: vi.fn<Visits["Service"]["updateGuests"]>(() =>
      Effect.succeed(sampleVisit),
    ),
    reschedule: vi.fn<Visits["Service"]["reschedule"]>(() =>
      Effect.succeed(sampleVisit),
    ),
    cancel: vi.fn<Visits["Service"]["cancel"]>(() => Effect.void),
  };

  const web = HttpRouter.toWebHandler(
    HttpApiLayer.pipe(
      Layer.provide([
        auth
          ? Layer.succeed(Auth, auth)
          : Layer.mock(Auth, { handler, getSession }),
        Layer.mock(Users, users),
        Layer.mock(Guests, guests),
        Layer.mock(Locations, locations),
        Layer.mock(Visits, visits),
        Platform,
      ]),
      Layer.provide(
        ConfigProvider.layer(
          ConfigProvider.fromUnknown({
            VITE_WEB_URL_BASE: WEB_ORIGIN,
          }),
        ),
      ),
    ),
  );
  onTestFinished(web.dispose);

  const request = (
    path: string,
    options?: {
      readonly method?: string;
      readonly body?: unknown;
      readonly headers?: Record<string, string>;
      readonly authenticated?: boolean;
    },
  ) =>
    web.handler(
      new Request(`https://api.example.com${path}`, {
        method:
          options?.method ?? (options?.body === undefined ? "GET" : "POST"),
        headers: {
          origin: WEB_ORIGIN,
          ...(options?.authenticated ? { cookie: SESSION_COOKIE } : {}),
          ...exactOptional(options?.body, () => ({
            "content-type": "application/json",
          })),
          ...options?.headers,
        },
        ...exactOptional(options?.body, (body) => ({
          body: JSON.stringify(body),
        })),
      }),
      testRuntimeContext,
    );

  return {
    request,
    authHandler,
    getSession,
    users,
    guests,
    locations,
    visits,
  };
};

const AuthTestLayer = Layer.mergeAll(
  DatabaseTest(),
  IdLayer.pipe(Layer.provide(SecureRandom.layerWebCrypto)),
  ConfigProvider.layer(
    ConfigProvider.fromUnknown({
      AUTH_SECRET: "test-only-session-secret-for-local-pglite",
      VITE_API_URL_BASE: "https://api.example.com",
      VITE_WEB_URL_BASE: WEB_ORIGIN,
    }),
  ),
);

describe("health and auth routes", () => {
  it("serves GET /api/health with credentialed CORS and handles OPTIONS preflight", async () => {
    const fixture = makeFixture();

    const response = await fixture.request("/api/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, service: "api" });
    expect(response.headers.get("access-control-allow-origin")).toBe(
      WEB_ORIGIN,
    );
    expect(response.headers.get("access-control-allow-credentials")).toBe(
      "true",
    );

    const preflight = await fixture.request("/api/health", {
      method: "OPTIONS",
      headers: {
        "access-control-request-method": "PATCH",
        "access-control-request-headers": SessionUserHeader,
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-headers")).toContain(
      SessionUserHeader,
    );
    const methods = preflight.headers.get("access-control-allow-methods") ?? "";
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      expect(methods).toContain(method);
    }
  });

  it("forwards GET and POST /api/auth/* to Auth and maps AuthRequestError to 500", async () => {
    const fixture = makeFixture();

    const sessionResponse = await fixture.request("/api/auth/get-session", {
      headers: { cookie: "better-auth.session_token=abc" },
    });
    expect(sessionResponse.status).toBe(200);
    expect(sessionResponse.headers.get("set-cookie")).toContain(
      "better-auth.session_token=test",
    );

    const signInResponse = await fixture.request("/api/auth/sign-in/email", {
      body: { email: "jack@example.com", password: "secret" },
    });
    expect(signInResponse.status).toBe(200);
    expect(await fixture.authHandler.mock.calls[1]?.[0]?.json()).toEqual({
      email: "jack@example.com",
      password: "secret",
    });

    fixture.authHandler.mockRejectedValueOnce(
      new Error("database unavailable"),
    );
    const failed = await fixture.request("/api/auth/get-session");
    expect(failed.status).toBe(500);
    expect(await failed.text()).not.toContain("database unavailable");
  });

  it.effect(
    "shares HTTPS sign-in limits across auth instances per Cloudflare IP",
    () =>
      Effect.gen(function* () {
        const url = Redacted.value(yield* DatabaseTestUrl);
        const first = makeFixture(yield* makeAuthInstance(url));
        const second = makeFixture(yield* makeAuthInstance(url));
        const signIn = (fixture: typeof first, ip: string) =>
          Effect.promise(() =>
            fixture.request("/api/auth/sign-in/email", {
              headers: { "cf-connecting-ip": ip },
              body: { email: "robin@example.com", password: "wrong-password" },
            }),
          );

        expect((yield* signIn(first, "192.0.2.1")).status).toBe(401);
        expect((yield* signIn(first, "192.0.2.1")).status).toBe(401);
        expect((yield* signIn(second, "192.0.2.1")).status).toBe(401);
        expect((yield* signIn(second, "192.0.2.1")).status).toBe(429);
        expect((yield* signIn(second, "192.0.2.2")).status).toBe(401);

        // In-memory counters give the same statuses in one process, so verify persistence.
        const database = yield* Database;
        const counters = database.query.authRateLimitsTable.findMany({
          columns: { count: true },
          orderBy: { count: "asc" },
        });
        expect(yield* counters).toEqual([{ count: 1 }, { count: 3 }]);

        // Reusing an expired counter resets it and prunes the other stale rows.
        yield* database.update(authRateLimitsTable).set({ lastRequest: 0 });
        expect((yield* signIn(first, "192.0.2.1")).status).toBe(401);
        expect(yield* counters).toEqual([{ count: 1 }]);
      }).pipe(Effect.provide(AuthTestLayer)),
    30_000,
  );
});

describe("user routes", () => {
  it.effect(
    "renews an aging Better Auth session through a private route",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const auth = yield* makeAuthInstance(
          Redacted.value(yield* DatabaseTestUrl),
        );
        const fixture = makeFixture(auth);

        const signup = yield* Effect.promise(() =>
          fixture.request("/api/auth/sign-up/email", {
            body: {
              email: "renew@example.com",
              name: "Jack",
              password: "test-password",
            },
          }),
        );
        expect(signup.status).toBe(200);
        const cookie = String.split(
          signup.headers.get("set-cookie") ?? "",
          ";",
        )[0];
        expect(cookie).toContain("session_token=");

        const ageSession = database
          .update(authSessionsTable)
          .set({ expiresAt: sql`now() + interval '5 days'` });
        const getUser = Effect.promise(() =>
          fixture.request("/api/user", { headers: { cookie } }),
        );

        const fresh = yield* getUser;
        expect(fresh.status).toBe(200);
        expect(fresh.headers.getSetCookie()).toHaveLength(0);

        yield* ageSession;
        const renewed = yield* getUser;
        expect(renewed.status).toBe(200);
        expect(renewed.headers.get("cache-control")).toBe("no-store");
        const [renewal] = renewed.headers.getSetCookie();
        expect(renewal).toContain(cookie);
        expect(renewal).toMatch(/Max-Age=[1-9]\d*/i);
        expect(renewal).toContain("HttpOnly");
        expect(renewal).toContain("Secure");

        const subsequent = yield* getUser;
        expect(subsequent.status).toBe(200);
        expect(subsequent.headers.getSetCookie()).toHaveLength(0);

        yield* ageSession;
        fixture.users.get.mockReturnValueOnce(
          Effect.fail(new UserNotFound({ userId: sampleUser.id })),
        );
        const failed = yield* getUser;
        expect(failed.status).toBe(401);
        expect(failed.headers.get("set-cookie")).toContain(cookie);

        yield* database.delete(authSessionsTable);
        const revoked = yield* getUser;
        expect(revoked.status).toBe(401);
        expect(revoked.headers.getSetCookie()).toEqual(
          expect.arrayContaining([
            expect.stringMatching(/session_token=;.*Max-Age=0/i),
            expect.stringMatching(/session_data=;.*Max-Age=0/i),
          ]),
        );
      }).pipe(Effect.provide(AuthTestLayer)),
    30_000,
  );

  it.each<[string, string, unknown?]>([
    ["GET", "/api/user"],
    ["PATCH", "/api/user", { displayName: "New Name" }],
    ["DELETE", "/api/user"],
    ["GET", "/api/guests"],
    ["POST", "/api/guests", { name: "William", photo: SAMPLE_PHOTO }],
    ["PATCH", `/api/guests/${GUEST_ID_1}`, { name: "Will" }],
    ["DELETE", `/api/guests/${GUEST_ID_1}`],
    ["GET", "/api/locations/saved"],
    ["PUT", `/api/locations/${LOCATION_ID}/saved`],
    ["DELETE", `/api/locations/${LOCATION_ID}/saved`],
    ["GET", "/api/visits"],
    ["GET", `/api/visits/${VISIT_ID}`],
    ["POST", "/api/visits", { eventId: EVENT_ID, guestIds: [GUEST_ID_1] }],
    ["PATCH", `/api/visits/${VISIT_ID}`, { guestIds: [GUEST_ID_1] }],
    ["DELETE", `/api/visits/${VISIT_ID}`],
  ])("requires a session for %s %s", async (method, path, body) => {
    const fixture = makeFixture();
    const response = await fixture.request(path, { method, body });

    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    for (const service of [
      fixture.users,
      fixture.guests,
      fixture.locations,
      fixture.visits,
    ]) {
      for (const operation of Object.values(service)) {
        expect(operation).not.toHaveBeenCalled();
      }
    }
  });

  it.each<[string, string, unknown?]>([
    ["GET", "/api/user"],
    ["PATCH", "/api/user", { displayName: "New Name" }],
    ["DELETE", "/api/user"],
    ["GET", "/api/guests"],
    ["POST", "/api/guests", { name: "William", photo: SAMPLE_PHOTO }],
    ["PATCH", `/api/guests/${GUEST_ID_1}`, { name: "Will" }],
    ["DELETE", `/api/guests/${GUEST_ID_1}`],
    ["GET", "/api/locations/saved"],
    ["PUT", `/api/locations/${LOCATION_ID}/saved`],
    ["DELETE", `/api/locations/${LOCATION_ID}/saved`],
    ["GET", "/api/visits"],
    ["GET", `/api/visits/${VISIT_ID}`],
    ["POST", "/api/visits", { eventId: EVENT_ID, guestIds: [GUEST_ID_1] }],
    ["PATCH", `/api/visits/${VISIT_ID}`, { guestIds: [GUEST_ID_1] }],
    ["DELETE", `/api/visits/${VISIT_ID}`],
  ])(
    "rejects %s %s when the asserted session User disagrees with the cookie",
    async (method, path, body) => {
      const fixture = makeFixture();
      const response = await fixture.request(path, {
        method,
        body,
        authenticated: true,
        headers: { [SessionUserHeader]: OTHER_USER_ID },
      });

      expect(response.status).toBe(401);
      expect(response.headers.get("cache-control")).toBe("no-store");
      for (const service of [
        fixture.users,
        fixture.guests,
        fixture.locations,
        fixture.visits,
      ]) {
        for (const operation of Object.values(service)) {
          expect(operation).not.toHaveBeenCalled();
        }
      }
    },
  );

  it("never grants access from the session-user header without a cookie", async () => {
    const fixture = makeFixture();
    const response = await fixture.request("/api/locations/saved", {
      headers: { [SessionUserHeader]: USER_ID },
    });

    expect(response.status).toBe(401);
    expect(fixture.locations.listSaved).not.toHaveBeenCalled();
  });

  it("maps malformed session user IDs and AuthRequestError to 500 with no-store", async () => {
    const fixture = makeFixture();

    fixture.getSession.mockReturnValueOnce(
      Effect.succeed(mockSession("not-a-uuid")),
    );
    const malformed = await fixture.request("/api/user", {
      authenticated: true,
    });
    expect(malformed.status).toBe(500);
    expect(malformed.headers.get("cache-control")).toBe("no-store");

    fixture.getSession.mockReturnValueOnce(
      Effect.fail(new AuthRequestError({ cause: new Error("auth down") })),
    );
    const authFailed = await fixture.request("/api/user", {
      authenticated: true,
    });
    expect(authFailed.status).toBe(500);
    expect(authFailed.headers.get("cache-control")).toBe("no-store");
    expect(fixture.users.get).not.toHaveBeenCalled();
  });

  it("reads, updates, and permanently removes the signed-in User", async () => {
    const fixture = makeFixture();

    const got = await fixture.request("/api/user", { authenticated: true });
    expect(got.status).toBe(200);
    expect(got.headers.get("cache-control")).toBe("no-store");
    expect(await got.json()).toEqual(Schema.encodeSync(User)(sampleUser));

    fixture.users.get.mockReturnValueOnce(
      Effect.fail(new UserNotFound({ userId: sampleUser.id })),
    );
    const missing = await fixture.request("/api/user", { authenticated: true });
    expect(missing.status).toBe(401);
    expect(missing.headers.get("cache-control")).toBe("no-store");

    const updated = await fixture.request("/api/user", {
      method: "PATCH",
      authenticated: true,
      body: { displayName: "  Jack B  " },
    });
    expect(updated.status).toBe(200);
    expect(fixture.users.update).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
      {
        displayName: "Jack B",
      },
    );

    const emptyPatch = await fixture.request("/api/user", {
      method: "PATCH",
      authenticated: true,
      body: {},
    });
    expect(emptyPatch.status).toBe(400);
    expect(emptyPatch.headers.get("cache-control")).toBe("no-store");

    const deleted = await fixture.request("/api/user", {
      method: "DELETE",
      authenticated: true,
    });
    expect(deleted.status).toBe(204);
    expect(fixture.users.remove).toHaveBeenCalledExactlyOnceWith(sampleUser.id);
  });
});

describe("guests routes", () => {
  it("lists active/archived Guests, creates with 201, updates, and archives", async () => {
    const fixture = makeFixture();

    const active = await fixture.request("/api/guests", {
      authenticated: true,
    });
    expect(active.status).toBe(200);
    expect(active.headers.get("cache-control")).toBe("no-store");
    expect(fixture.guests.listActive).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
    );
    expect(fixture.users.get).not.toHaveBeenCalled();

    const archived = await fixture.request("/api/guests?status=archived", {
      authenticated: true,
    });
    expect(archived.status).toBe(200);
    expect(fixture.guests.listArchived).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
    );

    const created = await fixture.request("/api/guests", {
      method: "POST",
      authenticated: true,
      body: { name: "  William ", photo: SAMPLE_PHOTO },
    });
    expect(created.status).toBe(201);
    expect(fixture.guests.create).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
      { name: "William", photo: SAMPLE_PHOTO },
    );

    fixture.guests.create.mockReturnValueOnce(
      Effect.fail(new GuestLimitReached({ limit: MAX_ACTIVE_GUESTS_PER_USER })),
    );
    expect(
      (
        await fixture.request("/api/guests", {
          method: "POST",
          authenticated: true,
          body: { name: "Birdie", photo: SAMPLE_PHOTO },
        })
      ).status,
    ).toBe(409);

    const updated = await fixture.request(`/api/guests/${GUEST_ID_1}`, {
      method: "PATCH",
      authenticated: true,
      body: { name: "Will" },
    });
    expect(updated.status).toBe(200);
    expect(fixture.guests.update).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
      sampleGuest.id,
      { name: "Will" },
    );

    fixture.guests.update.mockReturnValueOnce(
      Effect.fail(new GuestArchived({ guestId: sampleGuest.id })),
    );
    expect(
      (
        await fixture.request(`/api/guests/${GUEST_ID_1}`, {
          method: "PATCH",
          authenticated: true,
          body: { name: "Will" },
        })
      ).status,
    ).toBe(409);

    fixture.guests.archive.mockReturnValueOnce(
      Effect.fail(new GuestNotFound({ guestId: sampleGuest.id })),
    );
    expect(
      (
        await fixture.request(`/api/guests/${GUEST_ID_1}`, {
          method: "DELETE",
          authenticated: true,
        })
      ).status,
    ).toBe(404);
  });
});

describe("saved Locations", () => {
  const path = "/api/locations/saved";
  const location = `/api/locations/${LOCATION_ID}/saved`;

  it("uses only the session User and keeps the list private", async () => {
    const fixture = makeFixture();
    const saved = await fixture.request(`${location}?userId=someone-else`, {
      method: "PUT",
      authenticated: true,
    });
    expect(saved.status).toBe(204);
    expect(saved.headers.get("cache-control")).toBe("no-store");
    expect(fixture.locations.save).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
      sampleLocation.id,
    );

    const listed = await fixture.request(path, { authenticated: true });
    expect(listed.status).toBe(200);
    expect(listed.headers.get("cache-control")).toBe("no-store");
    expect(await listed.json()).toEqual([
      Schema.encodeSync(Location)(sampleLocation),
    ]);
    expect(fixture.locations.get).not.toHaveBeenCalled();
    expect(fixture.locations.listSaved).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
    );

    const removed = await fixture.request(location, {
      method: "DELETE",
      authenticated: true,
    });
    expect(removed.status).toBe(204);
    expect(removed.headers.get("cache-control")).toBe("no-store");
    expect(fixture.locations.unsave).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
      sampleLocation.id,
    );
  });

  it("rejects malformed IDs and reports missing Locations", async () => {
    const fixture = makeFixture();
    const invalid = await fixture.request("/api/locations/bad/saved", {
      method: "PUT",
      authenticated: true,
    });
    expect(invalid.status).toBe(400);
    expect(fixture.locations.save).not.toHaveBeenCalled();

    fixture.locations.save.mockReturnValueOnce(
      Effect.fail(new LocationNotFound({ locationId: sampleLocation.id })),
    );
    const missing = await fixture.request(location, {
      method: "PUT",
      authenticated: true,
    });
    expect(missing.status).toBe(404);
    expect(missing.headers.get("cache-control")).toBe("no-store");
    expect(await missing.json()).toEqual({
      _tag: "LocationNotFound",
      locationId: LOCATION_ID,
    });
  });
});

describe("public locations and schedule routes", () => {
  it.each(["/api/locations", `/api/locations/${LOCATION_ID}`])(
    "includes only the session User’s saved status on %s",
    async (path) => {
      const fixture = makeFixture();
      const response = await fixture.request(`${path}?viewerId=someone-else`, {
        authenticated: true,
      });
      expect(response.headers.get("cache-control")).toBe("no-store");
      const expectedLocation = {
        ...Schema.encodeSync(Location)(sampleLocation),
        viewer: { userId: USER_ID, saved: true },
      };
      expect(await response.json()).toEqual(
        path === "/api/locations" ? [expectedLocation] : expectedLocation,
      );
      expect(fixture.locations.listSaved).not.toHaveBeenCalled();
    },
  );

  it.each(["/api/locations", `/api/locations/${LOCATION_ID}`])(
    "returns an anonymous viewer for a malformed session User ID on %s",
    async (path) => {
      const fixture = makeFixture();
      fixture.getSession.mockReturnValueOnce(
        Effect.succeed(mockSession("not-a-uuid")),
      );
      const response = await fixture.request(path, { authenticated: true });

      expect(fixture.getSession).toHaveBeenCalledOnce();
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const anonymous = { viewer: null };
      expect(await response.json()).toMatchObject(
        path === "/api/locations" ? [anonymous] : anonymous,
      );
    },
  );

  it("treats an expired session as signed out on public Location routes", async () => {
    const fixture = makeFixture();
    fixture.getSession.mockReturnValueOnce(Effect.succeed(null));

    const response = await fixture.request(`/api/locations/${LOCATION_ID}`, {
      authenticated: true,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ viewer: null });
    expect(fixture.locations.get).toHaveBeenCalledExactlyOnceWith(
      sampleLocation.id,
      Option.none(),
    );
  });

  it("keeps Locations public when the session lookup fails", async () => {
    const fixture = makeFixture();
    fixture.getSession.mockReturnValueOnce(
      Effect.fail(new AuthRequestError({ cause: new Error("auth down") })),
    );
    const result = await fixture.request(`/api/locations/${LOCATION_ID}`, {
      authenticated: true,
    });
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(await result.json()).toMatchObject({ viewer: null });
  });

  it("serves Locations and public schedules without authentication", async () => {
    const fixture = makeFixture();

    const listed = await fixture.request("/api/locations");
    expect(listed.status).toBe(200);
    expect(await listed.json()).toEqual([
      {
        ...Schema.encodeSync(Location)(sampleLocation),
        viewer: null,
      },
    ]);
    expect(listed.headers.get("cache-control")).toBe("no-store");
    expect(fixture.getSession).not.toHaveBeenCalled();

    const got = await fixture.request(`/api/locations/${LOCATION_ID}`);
    expect(got.status).toBe(200);
    expect(got.headers.get("cache-control")).toBe("no-store");
    expect(fixture.locations.get).toHaveBeenCalledExactlyOnceWith(
      sampleLocation.id,
      Option.none(),
    );

    const badId = await fixture.request("/api/locations/not-12-chars-at-all");
    expect(badId.status).toBe(400);
    expect(badId.headers.get("cache-control")).toBe("no-store");

    fixture.locations.get.mockReturnValueOnce(
      Effect.fail(new LocationNotFound({ locationId: sampleLocation.id })),
    );
    const missing = await fixture.request(`/api/locations/${LOCATION_ID}`);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({
      _tag: "LocationNotFound",
      locationId: LOCATION_ID,
    });

    const events = await fixture.request(
      `/api/locations/${LOCATION_ID}/events?day=2026-12-05`,
    );
    expect(events.status).toBe(200);
    expect(events.headers.get("cache-control")).toBeNull();
    expect(await events.json()).toEqual([
      Schema.encodeSync(EventWithVisits)(sampleEventWithVisits),
    ]);
    expect(fixture.locations.getWithSchedule).toHaveBeenCalledWith(
      LOCATION_ID,
      "2026-12-05",
    );

    const today = await fixture.request(`/api/locations/${LOCATION_ID}/events`);
    expect(today.status).toBe(200);
    expect(fixture.locations.getWithSchedule).toHaveBeenLastCalledWith(
      LOCATION_ID,
      undefined,
    );
    expect(fixture.getSession).not.toHaveBeenCalled();

    const badDay = await fixture.request(
      `/api/locations/${LOCATION_ID}/events?day=2026-02-30`,
    );
    expect(badDay.status).toBe(400);

    fixture.locations.list.mockReturnValueOnce(
      Effect.fail(
        new EffectDrizzleQueryError({
          query: "SELECT * FROM locations",
          params: [],
          cause: new Error("pg down"),
        }),
      ),
    );
    expect((await fixture.request("/api/locations")).status).toBe(500);
  });
});

describe("visits routes", () => {
  it("lists, gets, schedules, joins, edits guests, reschedules, and cancels Visits", async () => {
    const fixture = makeFixture();

    const listed = await fixture.request("/api/visits", {
      authenticated: true,
    });
    expect(listed.status).toBe(200);
    expect(listed.headers.get("cache-control")).toBe("no-store");
    expect(await listed.json()).toEqual([
      Schema.encodeSync(VisitWithEvent)(sampleVisitWithEvent),
    ]);
    expect(fixture.visits.listUpcoming).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
    );
    expect(fixture.users.get).not.toHaveBeenCalled();

    const got = await fixture.request(`/api/visits/${VISIT_ID}`, {
      authenticated: true,
    });
    expect(got.status).toBe(200);
    expect(fixture.visits.get).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
      sampleVisit.id,
    );

    const scheduled = await fixture.request("/api/visits", {
      method: "POST",
      authenticated: true,
      body: {
        locationId: LOCATION_ID,
        startsAt: SAMPLE_SLOT,
        guestIds: [GUEST_ID_1],
      },
    });
    expect(scheduled.status).toBe(201);
    expect(fixture.visits.schedule).toHaveBeenCalledOnce();
    expect(fixture.visits.joinEvent).not.toHaveBeenCalled();

    const joined = await fixture.request("/api/visits", {
      method: "POST",
      authenticated: true,
      body: {
        eventId: EVENT_ID,
        guestIds: [GUEST_ID_1],
      },
    });
    expect(joined.status).toBe(201);
    expect(fixture.visits.joinEvent).toHaveBeenCalledOnce();

    const updatedGuests = await fixture.request(`/api/visits/${VISIT_ID}`, {
      method: "PATCH",
      authenticated: true,
      body: { guestIds: [GUEST_ID_1, GUEST_ID_2] },
    });
    expect(updatedGuests.status).toBe(200);
    expect(fixture.visits.updateGuests).toHaveBeenCalledOnce();

    const rescheduled = await fixture.request(`/api/visits/${VISIT_ID}`, {
      method: "PATCH",
      authenticated: true,
      body: { locationId: LOCATION_ID, startsAt: SAMPLE_SLOT },
    });
    expect(rescheduled.status).toBe(200);
    expect(fixture.visits.reschedule).toHaveBeenCalledOnce();

    const canceled = await fixture.request(`/api/visits/${VISIT_ID}`, {
      method: "DELETE",
      authenticated: true,
    });
    expect(canceled.status).toBe(204);
    expect(fixture.visits.cancel).toHaveBeenCalledExactlyOnceWith(
      sampleUser.id,
      sampleVisit.id,
    );
  });

  it("maps Visit domain errors to 404, 409, and 422 responses", async () => {
    const fixture = makeFixture();

    fixture.visits.joinEvent.mockReturnValueOnce(
      Effect.fail(new EventNotFound({ eventId: sampleVisit.eventId })),
    );
    expect(
      (
        await fixture.request("/api/visits", {
          method: "POST",
          authenticated: true,
          body: { eventId: EVENT_ID, guestIds: [GUEST_ID_1] },
        })
      ).status,
    ).toBe(404);

    fixture.visits.schedule.mockReturnValueOnce(
      Effect.fail(
        new VisitAlreadyExists({
          eventId: sampleVisit.eventId,
          userId: sampleUser.id,
        }),
      ),
    );
    expect(
      (
        await fixture.request("/api/visits", {
          method: "POST",
          authenticated: true,
          body: {
            locationId: LOCATION_ID,
            startsAt: SAMPLE_SLOT,
            guestIds: [GUEST_ID_1],
          },
        })
      ).status,
    ).toBe(409);

    fixture.visits.schedule.mockReturnValueOnce(
      Effect.fail(new VisitGuestsInvalid({ guestIds: [sampleGuest.id] })),
    );
    expect(
      (
        await fixture.request("/api/visits", {
          method: "POST",
          authenticated: true,
          body: {
            locationId: LOCATION_ID,
            startsAt: SAMPLE_SLOT,
            guestIds: [GUEST_ID_1],
          },
        })
      ).status,
    ).toBe(422);

    fixture.visits.cancel.mockReturnValueOnce(
      Effect.fail(new VisitNotFound({ visitId: sampleVisit.id })),
    );
    expect(
      (
        await fixture.request(`/api/visits/${VISIT_ID}`, {
          method: "DELETE",
          authenticated: true,
        })
      ).status,
    ).toBe(404);

    fixture.visits.cancel.mockReturnValueOnce(
      Effect.fail(
        new VisitAlreadyPassed({ startsAt: sampleEventWithVisits.startsAt }),
      ),
    );
    expect(
      (
        await fixture.request(`/api/visits/${VISIT_ID}`, {
          method: "DELETE",
          authenticated: true,
        })
      ).status,
    ).toBe(422);
  });
});
