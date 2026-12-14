import { describe, expect, layer } from "@effect/vitest";
import { DateTime, Effect, Schema } from "effect";
import { TestClock } from "effect/testing";

import {
  insertEvents,
  insertGuests,
  insertLocation,
  insertUsers,
  insertVisit,
  setTime,
  testId,
  TestLayer,
  withDatabaseOperations,
} from "../../../../__tests__/fixtures.js";
import { Database } from "../../../../lib/database/service.js";

import { authSessionsTable } from "../../../auth/contract/sql.js";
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

    it.effect("update fails with UserArchived for an archived User", () =>
      Effect.gen(function* () {
        const users = yield* Users;
        const userId = UserId.make(testId(104));

        yield* insertUsers([
          {
            id: userId,
            email: "archived-update@example.com",
            name: "Archived",
            archivedAt: now,
          },
        ]);

        const error = yield* users
          .update(userId, { photo: null })
          .pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "UserArchived", userId });
      }),
    );

    it.effect(
      "archive sets archivedAt, deletes sessions and future Visits only",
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
          const locationId = "archive-park";

          yield* insertUsers([
            { id: userId, email: "archive@example.com", name: "Archived" },
            {
              id: otherUserId,
              email: "archive-other@example.com",
              name: "Other",
            },
          ]);
          yield* database.insert(authSessionsTable).values([
            {
              id: testId(240),
              token: "archive-token-1",
              userId,
              expiresAt,
            },
            {
              id: testId(241),
              token: "archive-token-2",
              userId,
              expiresAt,
            },
            {
              id: testId(242),
              token: "archive-token-other",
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

          const { result: archived, operations } =
            yield* withDatabaseOperations(users.archive(userId));
          expect(operations).toContainEqual(
            expect.stringMatching(
              /delete from "auth_sessions".*update "users"/i,
            ),
          );

          expect(archived.archivedAt).toEqual(now);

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
          expect(remainingVisits).toEqual([{ id: pastVisitId }]);

          const remainingGuests =
            yield* database.query.visitGuestsTable.findMany({
              where: { userId },
              columns: { visitId: true },
            });
          expect(remainingGuests).toEqual([{ visitId: pastVisitId }]);

          const otherVisits = yield* database.query.visitsTable.findMany({
            where: { userId: otherUserId },
            columns: { id: true },
          });
          expect(otherVisits).toEqual([{ id: otherVisitId }]);

          const remainingEvents = yield* database.query.eventsTable.findMany({
            columns: { id: true },
            orderBy: { startsAt: "asc" },
          });
          expect(remainingEvents).toEqual([
            { id: pastEventId },
            { id: futureEventId },
          ]);
        }),
    );

    it.effect("archive is idempotent and keeps the original archivedAt", () =>
      Effect.gen(function* () {
        yield* setTime(now);

        const database = yield* Database;
        const users = yield* Users;
        const userId = UserId.make(testId(203));

        yield* insertUsers([
          { id: userId, email: "archive-twice@example.com", name: "Twice" },
        ]);

        const first = yield* users.archive(userId);
        yield* TestClock.adjust("1 hour");

        yield* database.insert(authSessionsTable).values({
          id: testId(243),
          token: "archive-token-late",
          userId,
          expiresAt,
        });

        const second = yield* users.archive(userId);

        expect(first.archivedAt).toEqual(now);
        expect(second.archivedAt).toEqual(now);

        const sessions = yield* database.query.authSessionsTable.findMany({
          where: { userId },
          columns: { id: true },
        });
        expect(sessions).toHaveLength(1);
      }),
    );

    it.effect("archive fails with UserNotFound for a missing User", () =>
      Effect.gen(function* () {
        const users = yield* Users;
        const missingId = UserId.make(testId(197));

        const error = yield* users.archive(missingId).pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "UserNotFound",
          userId: missingId,
        });
      }),
    );
  });
});
