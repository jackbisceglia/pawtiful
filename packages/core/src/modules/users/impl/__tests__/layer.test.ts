import { describe, expect, layer } from "@effect/vitest";
import { DateTime, Effect, Schema } from "effect";

import {
  insertEvents,
  insertGuests,
  insertLocation,
  insertUsers,
  insertVisit,
  setTime,
  testId,
  TestLayer,
} from "../../../../__tests__/fixtures.js";
import { Database } from "../../../../lib/database/service.js";
import {
  authAccountsTable,
  authSessionsTable,
} from "../../../auth/contract/sql.js";
import { DisplayName, User, UserId } from "../../contract/schema.js";
import { Users } from "../../contract/service.js";

const now = DateTime.makeUnsafe("2026-01-15T12:00:00Z");
const expiresAt = DateTime.toDateUtc(DateTime.add(now, { days: 1 }));

describe("Users", () => {
  layer(TestLayer, { timeout: "30 seconds" })("runtime", (it) => {
    it.effect("get returns a User and fails with UserNotFound", () =>
      Effect.gen(function* () {
        const users = yield* Users;
        const userId = UserId.make(testId(101));

        yield* insertUsers([
          { id: userId, email: "get@example.com", name: "Getter" },
        ]);

        const user = yield* users.get(userId);

        expect(Schema.is(User)(user)).toBe(true);
        expect(user.displayName).toBe("Getter");

        const missingId = UserId.make(testId(199));
        const error = yield* users.get(missingId).pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "UserNotFound",
          userId: missingId,
        });
      }),
    );

    it.effect("update changes only the provided fields", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const users = yield* Users;
        const userId = UserId.make(testId(103));

        yield* insertUsers([
          {
            id: userId,
            email: "update@example.com",
            name: "Before",
            image: "https://example.com/before.png",
          },
        ]);

        const renamed = yield* users.update(userId, {
          displayName: DisplayName.make("After"),
        });

        expect(renamed.displayName).toBe("After");
        expect(renamed.photo).toBe("https://example.com/before.png");

        const withoutPhoto = yield* users.update(userId, {
          photo: null,
        });

        expect(withoutPhoto.displayName).toBe("After");
        expect(withoutPhoto.photo).toBeNull();

        const row = yield* database.query.usersTable.findFirst({
          where: { id: userId },
          columns: { name: true, image: true },
        });
        expect(row).toEqual({ name: "After", image: null });

        const missingId = UserId.make(testId(198));
        const missingError = yield* users
          .update(missingId, { displayName: DisplayName.make("Nope") })
          .pipe(Effect.flip);

        expect(missingError).toMatchObject({
          _tag: "UserNotFound",
          userId: missingId,
        });
      }),
    );

    it.effect(
      "update rolls back when the resulting profile cannot decode",
      () =>
        Effect.gen(function* () {
          const database = yield* Database;
          const users = yield* Users;
          const userId = UserId.make(testId(104));
          const image = "https://example.com/before.png";
          yield* insertUsers([{ id: userId, name: "Untrimmed ", image }]);
          const failure = yield* users
            .update(userId, { photo: null })
            .pipe(Effect.flip);
          expect(failure._tag).toBe("SchemaError");
          const row = yield* database.query.usersTable.findFirst({
            where: { id: userId },
            columns: { image: true },
          });
          expect(row).toEqual({ image });
        }),
    );

    it.effect(
      "remove deletes credentials, sessions, Guests and all Visits while preserving shared Events",
      () =>
        Effect.gen(function* () {
          yield* setTime(now);

          const database = yield* Database;
          const users = yield* Users;

          const userId = UserId.make(testId(201));
          const otherUserId = UserId.make(testId(202));
          const pastEventId = testId(210);
          const futureEventId = testId(211);
          const soloEventId = testId(212);
          const pastVisitId = testId(220);
          const futureVisitId = testId(221);
          const otherVisitId = testId(222);
          const soloVisitId = testId(223);
          const guestId = testId(230);
          const otherGuestId = testId(231);
          const locationId = "removal-park";

          yield* insertUsers([
            { id: userId, email: "remove@example.com", name: "Deleted" },
            {
              id: otherUserId,
              email: "remove-other@example.com",
              name: "Other",
            },
          ]);
          yield* database.insert(authAccountsTable).values({
            id: testId(239),
            userId,
            accountId: userId,
            providerId: "credential",
            password: "test-hash",
          });
          yield* database.insert(authSessionsTable).values([
            {
              id: testId(240),
              token: "remove-token-1",
              userId,
              expiresAt,
            },
            {
              id: testId(241),
              token: "remove-token-2",
              userId,
              expiresAt,
            },
            {
              id: testId(242),
              token: "remove-token-other",
              userId: otherUserId,
              expiresAt,
            },
          ]);
          yield* insertLocation(locationId);
          yield* insertEvents([
            {
              id: pastEventId,
              locationId,
              startsAt: DateTime.subtract(now, { hours: 1 }),
            },
            {
              id: futureEventId,
              locationId,
              startsAt: DateTime.add(now, { hours: 1 }),
            },
            {
              id: soloEventId,
              locationId,
              startsAt: DateTime.add(now, { hours: 2 }),
            },
          ]);
          yield* insertGuests([
            { id: guestId, userId, name: "Birdie" },
            { id: otherGuestId, userId: otherUserId, name: "Rex" },
          ]);
          yield* insertVisit({
            id: pastVisitId,
            eventId: pastEventId,
            userId,
            guestIds: [guestId],
          });
          yield* insertVisit({
            id: futureVisitId,
            eventId: futureEventId,
            userId,
            guestIds: [guestId],
          });
          yield* insertVisit({
            id: otherVisitId,
            eventId: futureEventId,
            userId: otherUserId,
            guestIds: [otherGuestId],
          });
          yield* insertVisit({
            id: soloVisitId,
            eventId: soloEventId,
            userId,
            guestIds: [guestId],
          });

          yield* users.remove(userId);
          expect(yield* users.get(userId).pipe(Effect.flip)).toMatchObject({
            _tag: "UserNotFound",
            userId,
          });
          expect(
            yield* database.query.authAccountsTable.findMany({
              where: { userId },
            }),
          ).toEqual([]);
          expect(
            yield* database.query.guestsTable.findMany({ where: { userId } }),
          ).toEqual([]);

          const sessions = yield* database.query.authSessionsTable.findMany({
            where: { userId },
            columns: { id: true },
          });
          expect(sessions).toEqual([]);

          const otherSessions =
            yield* database.query.authSessionsTable.findMany({
              where: { userId: otherUserId },
              columns: { id: true },
            });
          expect(otherSessions).toHaveLength(1);

          const remainingVisits = yield* database.query.visitsTable.findMany({
            where: { userId },
            columns: { id: true },
          });
          expect(remainingVisits).toEqual([]);

          const remainingGuests =
            yield* database.query.visitGuestsTable.findMany({
              where: { userId },
              columns: { visitId: true },
            });
          expect(remainingGuests).toEqual([]);

          const otherVisits = yield* database.query.visitsTable.findMany({
            where: { userId: otherUserId },
            columns: { id: true },
          });
          expect(otherVisits).toEqual([{ id: otherVisitId }]);

          const remainingEvents = yield* database.query.eventsTable.findMany({
            columns: { id: true },
            orderBy: { startsAt: "asc" },
          });
          expect(remainingEvents).toEqual([{ id: futureEventId }]);
          yield* insertUsers([
            { id: testId(250), email: "remove@example.com" },
          ]);
        }),
    );

    it.effect(
      "remove rolls back the cascade and empty Event cleanup with its caller",
      () =>
        Effect.gen(function* () {
          const database = yield* Database;
          const users = yield* Users;
          const userId = UserId.make(testId(203));
          const guestId = testId(251);
          const eventId = testId(252);
          const locationId = "rollback-prk";
          yield* insertUsers([{ id: userId }]);
          yield* insertGuests([{ id: guestId, userId }]);
          yield* insertLocation(locationId);
          yield* insertEvents([{ id: eventId, locationId, startsAt: now }]);
          yield* insertVisit({
            id: testId(253),
            eventId,
            userId,
            guestIds: [guestId],
          });
          const error = yield* database
            .transaction(() =>
              users.remove(userId).pipe(Effect.andThen(Effect.fail("abort"))),
            )
            .pipe(Effect.flip);
          expect(error).toBe("abort");
          expect((yield* users.get(userId)).id).toBe(userId);
          expect(
            yield* database.query.eventsTable.findFirst({
              where: { id: eventId },
            }),
          ).toBeDefined();
          expect(
            yield* database.query.visitGuestsTable.findFirst({
              where: { userId },
            }),
          ).toMatchObject({ guestId });
        }),
    );

    it.effect(
      "remove deletes a User without Visits even if their profile cannot decode",
      () =>
        Effect.gen(function* () {
          const users = yield* Users;
          const userId = UserId.make(testId(204));
          yield* insertUsers([{ id: userId, name: " " }]);
          yield* users.remove(userId);
          expect(yield* users.get(userId).pipe(Effect.flip)).toMatchObject({
            _tag: "UserNotFound",
            userId,
          });
        }),
    );

    it.effect("remove fails with UserNotFound for a missing User", () =>
      Effect.gen(function* () {
        const users = yield* Users;
        const missingId = UserId.make(testId(197));

        const error = yield* users.remove(missingId).pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "UserNotFound",
          userId: missingId,
        });
      }),
    );
  });
});
