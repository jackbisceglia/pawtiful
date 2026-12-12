import { describe, expect, layer } from "@effect/vitest";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";
import { TestClock } from "effect/testing";

import {
  insertEvents,
  insertGuests,
  insertLocation,
  insertUsers,
  insertVisit,
  testId as uuid,
  TestLayer,
} from "../../../../__tests__/fixtures.js";
import { Database } from "../../../../lib/database/service.js";
import { Id } from "../../../../lib/id/service.js";
import { authSessionsTable } from "../../../auth/contract/sql.js";
import { eventsTable } from "../../../events/contract/sql.js";
import { visitGuestsTable, visitsTable } from "../../../visits/contract/sql.js";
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
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PAST_START = new Date(Date.UTC(2026, 0, 15, 11, 0, 0));
const FUTURE_START = new Date(Date.UTC(2026, 0, 15, 13, 0, 0));
const SOLO_START = new Date(Date.UTC(2026, 0, 15, 14, 0, 0));

describe("Users", () => {
  layer(TestLayer, { timeout: "30 seconds" })("runtime", (it) => {
    it.effect("get returns a User and fails with UserNotFound", () =>
      Effect.gen(function* () {
        const users = yield* Users;
        const userId = UserId.make(uuid(101));

        yield* insertUsers([
          { id: userId, email: "get@example.com", name: "Getter" },
        ]);

        const user = yield* users.get(userId);

        expect(Schema.is(User)(user)).toBe(true);
        expect(user.displayName).toBe("Getter");

        const missingId = UserId.make(uuid(199));
        const error = yield* users.get(missingId).pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "UserNotFound",
          key: "id",
          value: missingId,
        });
      }),
    );

    it.effect("getByEmail finds a User and fails with UserNotFound", () =>
      Effect.gen(function* () {
        const users = yield* Users;
        const userId = UserId.make(uuid(102));
        const email = EmailAddress.make("get-by-email@example.com");

        yield* insertUsers([{ id: userId, email, name: "Emailed" }]);

        const user = yield* users.getByEmail(email);

        expect(user.id).toBe(userId);

        const missingEmail = EmailAddress.make("missing@example.com");
        const error = yield* users.getByEmail(missingEmail).pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "UserNotFound",
          key: "email",
          value: missingEmail,
        });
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

        expect(error).toMatchObject({ _tag: "UserAlreadyExists", email });
      }),
    );

    it.effect("create passes other unique violations through", () => {
      // Pin the generated id to an existing User's, so the insert hits the
      // primary key rather than the email index.
      const takenId = UserId.make(uuid(105));
      const PinnedId = Layer.mock(Id, {
        makeFromBrandedSchema: (schema) => Effect.succeed(schema.make(takenId)),
      });

      return Effect.gen(function* () {
        const users = yield* Users;
        yield* insertUsers([{ id: takenId }]);

        const error = yield* users
          .create({
            email: EmailAddress.make("fresh@example.com"),
            displayName: DisplayName.make("Fresh"),
          })
          .pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "EffectDrizzleQueryError" });
      }).pipe(
        Effect.provide(Layer.fresh(UsersLayer).pipe(Layer.provide(PinnedId))),
      );
    });

    it.effect("update changes only the provided fields", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const users = yield* Users;
        const userId = UserId.make(uuid(103));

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

        const rephotoed = yield* users.update(userId, {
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

        expect(missingError).toMatchObject({
          _tag: "UserNotFound",
          key: "id",
          value: missingId,
        });
      }),
    );

    it.effect("update fails with UserArchived for an archived User", () =>
      Effect.gen(function* () {
        const users = yield* Users;
        const userId = UserId.make(uuid(104));

        yield* insertUsers([
          {
            id: userId,
            email: "archived-update@example.com",
            name: "Archived",
            archivedAt: new Date(NOW),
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
          yield* TestClock.setTime(NOW);

          const database = yield* Database;
          const users = yield* Users;

          const userId = UserId.make(uuid(201));
          const otherUserId = UserId.make(uuid(202));
          const pastEventId = uuid(210);
          const futureEventId = uuid(211);
          const soloEventId = uuid(212);
          const pastVisitId = uuid(220);
          const futureVisitId = uuid(221);
          const otherVisitId = uuid(222);
          const soloVisitId = uuid(223);
          const guestId = uuid(230);
          const otherGuestId = uuid(231);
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
              id: uuid(240),
              token: "archive-token-1",
              userId,
              expiresAt: new Date(NOW + DAY),
            },
            {
              id: uuid(241),
              token: "archive-token-2",
              userId,
              expiresAt: new Date(NOW + DAY),
            },
            {
              id: uuid(242),
              token: "archive-token-other",
              userId: otherUserId,
              expiresAt: new Date(NOW + DAY),
            },
          ]);
          yield* insertLocation(locationId);
          yield* insertEvents([
            { id: pastEventId, locationId, startsAt: PAST_START },
            { id: futureEventId, locationId, startsAt: FUTURE_START },
            { id: soloEventId, locationId, startsAt: SOLO_START },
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

          const archived = yield* users.archive(userId);

          expect(archived.archivedAt?.epochMilliseconds).toBe(NOW);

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

          // The implicit Event left empty is removed; one another User still
          // attends survives.
          const remainingEvents = yield* database
            .select({ id: eventsTable.id })
            .from(eventsTable)
            .orderBy(eventsTable.startsAt);
          expect(remainingEvents.map((event) => event.id)).toEqual([
            pastEventId,
            futureEventId,
          ]);
        }),
    );

    it.effect("archive is idempotent and keeps the original archivedAt", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);

        const database = yield* Database;
        const users = yield* Users;
        const userId = UserId.make(uuid(203));

        yield* insertUsers([
          { id: userId, email: "archive-twice@example.com", name: "Twice" },
        ]);

        const first = yield* users.archive(userId);
        yield* TestClock.setTime(NOW + HOUR);

        // Rows created after the first archive must survive the second call.
        yield* database.insert(authSessionsTable).values({
          id: uuid(243),
          token: "archive-token-late",
          userId,
          expiresAt: new Date(NOW + DAY),
        });

        const second = yield* users.archive(userId);

        expect(first.archivedAt?.epochMilliseconds).toBe(NOW);
        expect(second.archivedAt?.epochMilliseconds).toBe(NOW);

        const sessions = yield* database
          .select()
          .from(authSessionsTable)
          .where(eq(authSessionsTable.userId, userId));
        expect(sessions).toHaveLength(1);
      }),
    );

    it.effect("archive fails with UserNotFound for a missing User", () =>
      Effect.gen(function* () {
        const users = yield* Users;
        const missingId = UserId.make(uuid(197));

        const error = yield* users.archive(missingId).pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "UserNotFound",
          key: "id",
          value: missingId,
        });
      }),
    );
  });
});
