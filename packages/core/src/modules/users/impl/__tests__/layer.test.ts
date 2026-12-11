import { describe, expect, layer } from "@effect/vitest";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Equal, Layer, Ref, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { TestClock } from "effect/testing";

import { DatabaseTest } from "../../../../lib/database/testing.js";
import { Database } from "../../../../lib/database/service.js";
import { IdLayer } from "../../../../lib/id/service.js";
import { authSessionsTable } from "../../../auth/contract/sql.js";
import { EventId } from "../../../events/contract/schema.js";
import { Events } from "../../../events/contract/service.js";
import { eventsTable } from "../../../events/contract/sql.js";
import { guestsTable } from "../../../guests/contract/sql.js";
import { locationsTable } from "../../../locations/contract/sql.js";
import { visitGuestsTable, visitsTable } from "../../../visits/contract/sql.js";
import {
  UserAlreadyExists,
  UserArchived,
  UserNotFound,
} from "../../contract/errors.js";
import {
  DisplayName,
  EmailAddress,
  User,
  UserId,
} from "../../contract/schema.js";
import { Users } from "../../contract/service.js";
import { usersTable } from "../../contract/sql.js";
import { UsersLayer } from "../layer.js";

const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);
const PAST_START = new Date(Date.UTC(2026, 0, 15, 11, 0, 0));
const FUTURE_START = new Date(Date.UTC(2026, 0, 15, 13, 0, 0));

const uuid = (suffix: number) =>
  `00000000-0000-4000-8000-${suffix.toString(16).padStart(12, "0")}`;

/** Event IDs given to `Events.cleanupEmptyImplicit`, across the whole block. */
const cleanupCalls = Ref.makeUnsafe<readonly EventId[]>([]);

const EventsTest = Layer.succeed(
  Events,
  Events.of({
    get: () => Effect.die("Events.get is unused"),
    listByLocation: () => Effect.die("Events.listByLocation is unused"),
    ensureImplicit: () => Effect.die("Events.ensureImplicit is unused"),
    cleanupEmptyImplicit: (eventIds) =>
      Ref.update(cleanupCalls, (calls) => [...calls, ...eventIds]),
  }),
);

const TestLayer = UsersLayer.pipe(
  Layer.provideMerge(DatabaseTest()),
  Layer.provide(IdLayer),
  Layer.provide(SecureRandom.layerWebCrypto),
  Layer.provide(EventsTest),
);

const location = {
  title: "Test Park",
  address: null,
  city: "Brookline",
  region: "MA",
  zip: "02446",
  country: "US",
  latitude: 42.3467,
  longitude: -71.1206,
  timezone: "America/New_York",
} as const;

describe("Users", () => {
  layer(TestLayer, { timeout: "30 seconds" })("runtime", (it) => {
    it.effect("get returns a User and fails with UserNotFound", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const users = yield* Users;
        const userId = uuid(101);

        yield* database.insert(usersTable).values({
          id: userId,
          email: "get@example.com",
          name: "Getter",
        });

        const user = yield* users.get(UserId.make(userId));

        expect(Schema.is(User)(user)).toBe(true);
        expect(user.displayName).toBe("Getter");

        const missingId = UserId.make(uuid(199));
        const error = yield* users.get(missingId).pipe(Effect.flip);

        expect(error).toBeInstanceOf(UserNotFound);
        expect(
          Equal.equals(
            error,
            new UserNotFound({ key: "id", value: missingId }),
          ),
        ).toBe(true);
      }),
    );

    it.effect("getByEmail finds a User and fails with UserNotFound", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const users = yield* Users;
        const userId = uuid(102);
        const email = EmailAddress.make("get-by-email@example.com");

        yield* database.insert(usersTable).values({
          id: userId,
          email,
          name: "Emailed",
        });

        const user = yield* users.getByEmail(email);

        expect(user.id).toBe(userId);

        const missingEmail = EmailAddress.make("missing@example.com");
        const error = yield* users.getByEmail(missingEmail).pipe(Effect.flip);

        expect(error).toBeInstanceOf(UserNotFound);
        expect(
          Equal.equals(
            error,
            new UserNotFound({ key: "email", value: missingEmail }),
          ),
        ).toBe(true);
      }),
    );

    it.effect("create inserts a User and rejects a duplicate email", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const users = yield* Users;
        const email = EmailAddress.make("create@example.com");

        const created = yield* users.create({
          email,
          displayName: DisplayName.make("Created"),
        });

        expect(Schema.is(User)(created)).toBe(true);
        expect(created.id).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        );
        expect(created.emailVerified).toBe(false);
        expect(created.photo).toBeNull();

        const rows = yield* database
          .select()
          .from(usersTable)
          .where(eq(usersTable.id, created.id));
        expect(rows.map((row) => row.name)).toEqual(["Created"]);

        const error = yield* users
          .create({
            email,
            displayName: DisplayName.make("Duplicate"),
          })
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(UserAlreadyExists);
        expect(Equal.equals(error, new UserAlreadyExists({ email }))).toBe(
          true,
        );
      }),
    );

    it.effect("update changes only the provided fields", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const users = yield* Users;
        const userId = uuid(103);

        yield* database.insert(usersTable).values({
          id: userId,
          email: "update@example.com",
          name: "Before",
          image: "https://example.com/before.png",
        });

        const renamed = yield* users.update(UserId.make(userId), {
          displayName: DisplayName.make("After"),
        });

        expect(renamed.displayName).toBe("After");
        expect(renamed.photo).toBe("https://example.com/before.png");

        const rephotoed = yield* users.update(UserId.make(userId), {
          photo: null,
        });

        expect(rephotoed.displayName).toBe("After");
        expect(rephotoed.photo).toBeNull();

        const rows = yield* database
          .select()
          .from(usersTable)
          .where(eq(usersTable.id, userId));
        expect(rows.map((row) => [row.name, row.image])).toEqual([
          ["After", null],
        ]);

        const missingId = UserId.make(uuid(198));
        const missingError = yield* users
          .update(missingId, { displayName: DisplayName.make("Nope") })
          .pipe(Effect.flip);

        expect(missingError).toBeInstanceOf(UserNotFound);
        expect(
          Equal.equals(
            missingError,
            new UserNotFound({ key: "id", value: missingId }),
          ),
        ).toBe(true);
      }),
    );

    it.effect("update fails with UserArchived for an archived User", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const users = yield* Users;
        const userId = uuid(104);

        yield* database.insert(usersTable).values({
          id: userId,
          email: "archived-update@example.com",
          name: "Archived",
          archivedAt: new Date(NOW),
        });

        const error = yield* users
          .update(UserId.make(userId), { photo: null })
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(UserArchived);
        expect(
          Equal.equals(
            error,
            new UserArchived({ userId: UserId.make(userId) }),
          ),
        ).toBe(true);
      }),
    );

    it.effect(
      "archive sets archivedAt, deletes sessions and future Visits only",
      () =>
        Effect.gen(function* () {
          yield* Ref.set(cleanupCalls, []);
          yield* TestClock.setTime(NOW);

          const database = yield* Database;
          const users = yield* Users;

          const userId = uuid(201);
          const otherUserId = uuid(202);
          const pastEventId = uuid(210);
          const futureEventId = uuid(211);
          const pastVisitId = uuid(220);
          const futureVisitId = uuid(221);
          const otherVisitId = uuid(222);
          const guestId = uuid(230);
          const locationId = "archive-park";

          yield* database.insert(usersTable).values([
            {
              id: userId,
              email: "archive@example.com",
              name: "Archived",
            },
            {
              id: otherUserId,
              email: "archive-other@example.com",
              name: "Other",
            },
          ]);
          yield* database.insert(authSessionsTable).values([
            {
              id: uuid(240),
              token: "archive-token-1",
              userId,
              expiresAt: new Date(NOW + 86_400_000),
            },
            {
              id: uuid(241),
              token: "archive-token-2",
              userId,
              expiresAt: new Date(NOW + 86_400_000),
            },
            {
              id: uuid(242),
              token: "archive-token-other",
              userId: otherUserId,
              expiresAt: new Date(NOW + 86_400_000),
            },
          ]);
          yield* database
            .insert(locationsTable)
            .values({ id: locationId, ...location });
          yield* database.insert(eventsTable).values([
            {
              id: pastEventId,
              _tag: "implicit",
              locationId,
              startsAt: PAST_START,
              details: { _tag: "implicit" },
            },
            {
              id: futureEventId,
              _tag: "implicit",
              locationId,
              startsAt: FUTURE_START,
              details: { _tag: "implicit" },
            },
          ]);
          yield* database.insert(guestsTable).values({
            id: guestId,
            userId,
            name: "Birdie",
            photo: "https://example.com/birdie.png",
          });
          yield* database.insert(visitsTable).values([
            { id: pastVisitId, eventId: pastEventId, userId },
            { id: futureVisitId, eventId: futureEventId, userId },
            { id: otherVisitId, eventId: futureEventId, userId: otherUserId },
          ]);
          yield* database.insert(visitGuestsTable).values([
            { visitId: pastVisitId, guestId, userId },
            { visitId: futureVisitId, guestId, userId },
          ]);

          const archived = yield* users.archive(UserId.make(userId));

          expect(
            archived.archivedAt === null
              ? null
              : DateTime.toDateUtc(archived.archivedAt).getTime(),
          ).toBe(NOW);

          const sessions = yield* database
            .select()
            .from(authSessionsTable)
            .where(eq(authSessionsTable.userId, userId));
          expect(sessions).toEqual([]);

          const otherSessions = yield* database
            .select()
            .from(authSessionsTable)
            .where(eq(authSessionsTable.userId, otherUserId));
          expect(otherSessions).toHaveLength(1);

          const remainingVisits = yield* database
            .select()
            .from(visitsTable)
            .where(eq(visitsTable.userId, userId));
          expect(remainingVisits.map((visit) => visit.id)).toEqual([
            pastVisitId,
          ]);

          const remainingGuests = yield* database
            .select()
            .from(visitGuestsTable)
            .where(eq(visitGuestsTable.userId, userId));
          expect(remainingGuests.map((guest) => guest.visitId)).toEqual([
            pastVisitId,
          ]);

          const otherVisits = yield* database
            .select()
            .from(visitsTable)
            .where(eq(visitsTable.userId, otherUserId));
          expect(otherVisits.map((visit) => visit.id)).toEqual([otherVisitId]);

          expect(yield* Ref.get(cleanupCalls)).toEqual([
            EventId.make(futureEventId),
          ]);
        }),
    );

    it.effect("archive is idempotent and keeps the original archivedAt", () =>
      Effect.gen(function* () {
        yield* Ref.set(cleanupCalls, []);
        yield* TestClock.setTime(NOW);

        const database = yield* Database;
        const users = yield* Users;
        const userId = uuid(203);

        yield* database.insert(usersTable).values({
          id: userId,
          email: "archive-twice@example.com",
          name: "Twice",
        });

        const first = yield* users.archive(UserId.make(userId));
        yield* TestClock.setTime(NOW + 3_600_000);

        // Rows created after the first archive must survive the second call.
        yield* database.insert(authSessionsTable).values({
          id: uuid(243),
          token: "archive-token-late",
          userId,
          expiresAt: new Date(NOW + 86_400_000),
        });

        const second = yield* users.archive(UserId.make(userId));

        expect(Equal.equals(first.archivedAt, second.archivedAt)).toBe(true);
        expect(
          second.archivedAt === null
            ? null
            : DateTime.toDateUtc(second.archivedAt).getTime(),
        ).toBe(NOW);

        const sessions = yield* database
          .select()
          .from(authSessionsTable)
          .where(eq(authSessionsTable.userId, userId));
        expect(sessions).toHaveLength(1);
        expect(yield* Ref.get(cleanupCalls)).toEqual([]);
      }),
    );

    it.effect("archive fails with UserNotFound for a missing User", () =>
      Effect.gen(function* () {
        yield* Ref.set(cleanupCalls, []);
        const users = yield* Users;
        const missingId = UserId.make(uuid(197));

        const error = yield* users.archive(missingId).pipe(Effect.flip);

        expect(error).toBeInstanceOf(UserNotFound);
        expect(
          Equal.equals(
            error,
            new UserNotFound({ key: "id", value: missingId }),
          ),
        ).toBe(true);
        expect(yield* Ref.get(cleanupCalls)).toEqual([]);
      }),
    );
  });
});
