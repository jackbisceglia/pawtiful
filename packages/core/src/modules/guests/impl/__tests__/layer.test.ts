import { describe, expect, layer } from "@effect/vitest";
import { Array, DateTime, Effect, Schema } from "effect";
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
} from "../../../../__tests__/fixtures.js";
import { Database } from "../../../../lib/database/service.js";
import { PhotoUrl } from "../../../../lib/schema.js";
import { UserId } from "../../../users/contract/schema.js";
import { CreateGuestInput, GuestId, GuestName } from "../../contract/schema.js";
import { Guests } from "../../contract/service.js";

const now = DateTime.makeUnsafe("2026-12-10T12:00:00Z");
const photo = PhotoUrl.make("https://example.com/guest.png");
const decodeCreateInput = Schema.decodeEffect(CreateGuestInput);

describe("Guests", () => {
  layer(TestLayer, { timeout: "60 seconds" })("layer", (it) => {
    it.effect("creates an active Guest and lists it", () =>
      Effect.gen(function* () {
        yield* setTime(now);

        const guests = yield* Guests;
        const userId = UserId.make(testId(1));

        yield* insertUsers([{ id: userId }]);

        const created = yield* guests.create(
          userId,
          yield* decodeCreateInput({ name: "  Rex  ", photo }),
        );

        expect(created.name).toBe("Rex");
        expect(created.archivedAt).toBeNull();
        expect(created.userId).toBe(userId);
        expect(Schema.is(GuestId)(created.id)).toBe(true);

        expect(yield* guests.listActive(userId)).toEqual([created]);
        expect(yield* guests.listArchived(userId)).toEqual([]);
      }),
    );

    it.effect("lists active Guests ordered by creation", () =>
      Effect.gen(function* () {
        const guests = yield* Guests;
        const userId = UserId.make(testId(2));

        yield* insertUsers([{ id: userId }]);
        yield* insertGuests([
          {
            id: testId(201),
            userId,
            name: "Newer",
            createdAt: now,
          },
          {
            id: testId(202),
            userId,
            name: "Older",
            createdAt: DateTime.subtract(now, { hours: 1 }),
          },
        ]);

        const active = yield* guests.listActive(userId);

        expect(active.map((guest) => guest.name)).toEqual(["Older", "Newer"]);
      }),
    );

    it.effect("caps active Guests at the limit, ignoring archived ones", () =>
      Effect.gen(function* () {
        yield* setTime(now);

        const guests = yield* Guests;
        const userId = UserId.make(testId(3));

        yield* insertUsers([{ id: userId }]);
        yield* insertGuests(
          Array.makeBy(9, (index) => ({
            id: testId(300 + index),
            userId,
          })),
        );
        yield* insertGuests([{ id: testId(309), userId, archivedAt: now }]);

        // Nine active plus one archived: the tenth active Guest still fits.
        const tenth = yield* guests.create(
          userId,
          yield* decodeCreateInput({ name: "Tenth", photo }),
        );

        expect(tenth.archivedAt).toBeNull();

        const error = yield* guests
          .create(userId, yield* decodeCreateInput({ name: "Eleventh", photo }))
          .pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "GuestLimitReached", limit: 10 });
      }),
    );

    it.effect("updates only the provided fields", () =>
      Effect.gen(function* () {
        yield* setTime(now);

        const guests = yield* Guests;
        const userId = UserId.make(testId(4));
        const guestId = GuestId.make(testId(401));

        yield* insertUsers([{ id: userId }]);
        yield* insertGuests([{ id: guestId, userId, name: "Rex" }]);

        const renamed = yield* guests.update(userId, guestId, {
          name: GuestName.make("Rexy"),
        });

        expect(renamed.name).toBe("Rexy");
        expect(renamed.photo).toBe(photo);

        const newPhoto = PhotoUrl.make("https://example.com/rexy.png");
        const withNewPhoto = yield* guests.update(userId, guestId, {
          photo: newPhoto,
        });

        expect(withNewPhoto.name).toBe("Rexy");
        expect(withNewPhoto.photo).toBe(newPhoto);

        const unchanged = yield* guests.update(userId, guestId, {});

        expect(unchanged).toEqual(withNewPhoto);
      }),
    );

    it.effect("reports another User's Guest as not found", () =>
      Effect.gen(function* () {
        const guests = yield* Guests;
        const owner = UserId.make(testId(5));
        const guestId = GuestId.make(testId(501));
        const other = UserId.make(testId(51));

        yield* insertUsers([{ id: owner }, { id: other }]);
        yield* insertGuests([{ id: guestId, userId: owner }]);

        const error = yield* guests
          .update(other, guestId, {
            name: GuestName.make("Hijacked"),
          })
          .pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "GuestNotFound",
          guestId,
        });
      }),
    );

    it.effect("rejects updating an archived Guest", () =>
      Effect.gen(function* () {
        const guests = yield* Guests;
        const userId = UserId.make(testId(6));
        const guestId = GuestId.make(testId(601));

        yield* insertUsers([{ id: userId }]);
        yield* insertGuests([{ id: guestId, userId, archivedAt: now }]);

        const error = yield* guests
          .update(userId, guestId, {
            name: GuestName.make("Still here"),
          })
          .pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "GuestArchived",
          guestId,
        });
      }),
    );

    it.effect("archives a Guest, pruning only future Visits", () =>
      Effect.gen(function* () {
        yield* setTime(now);

        const guests = yield* Guests;
        const userId = UserId.make(testId(7));
        const locationId = "park-guest07";
        const guestId = GuestId.make(testId(701));
        const otherGuestId = GuestId.make(testId(702));
        const emptiedEventId = testId(710);
        const sharedEventId = testId(711);
        const pastEventId = testId(712);
        const emptiedVisitId = testId(720);
        const sharedVisitId = testId(721);
        const pastVisitId = testId(722);

        yield* insertUsers([{ id: userId }]);
        yield* insertLocation(locationId);
        yield* insertGuests([
          { id: guestId, userId, name: "Target" },
          { id: otherGuestId, userId, name: "Other" },
        ]);
        yield* insertEvents([
          {
            id: emptiedEventId,
            locationId,
            startsAt: DateTime.add(now, { hours: 1 }),
          },
          {
            id: sharedEventId,
            locationId,
            startsAt: DateTime.add(now, { hours: 2 }),
          },
          {
            id: pastEventId,
            locationId,
            startsAt: DateTime.subtract(now, { hours: 1 }),
          },
        ]);
        yield* insertVisit({
          id: emptiedVisitId,
          eventId: emptiedEventId,
          userId,
          guestIds: [guestId],
        });
        yield* insertVisit({
          id: sharedVisitId,
          eventId: sharedEventId,
          userId,
          guestIds: [guestId, otherGuestId],
        });
        yield* insertVisit({
          id: pastVisitId,
          eventId: pastEventId,
          userId,
          guestIds: [guestId],
        });

        const archived = yield* guests.archive(userId, guestId);

        expect(archived.archivedAt).toEqual(now);

        const database = yield* Database;
        const remainingEvents = yield* database.query.eventsTable.findMany({
          where: { locationId },
          columns: { id: true },
          orderBy: { startsAt: "asc" },
        });
        expect(remainingEvents).toEqual([
          { id: pastEventId },
          { id: sharedEventId },
        ]);

        const remainingVisits = yield* database.query.visitsTable.findMany({
          where: { userId },
          columns: { id: true },
          with: { guests: { columns: { id: true } } },
          orderBy: { id: "asc" },
        });
        expect(remainingVisits).toEqual([
          { id: sharedVisitId, guests: [{ id: otherGuestId }] },
          { id: pastVisitId, guests: [{ id: guestId }] },
        ]);

        expect(yield* guests.listActive(userId)).toMatchObject([
          { id: otherGuestId },
        ]);
        expect(yield* guests.listArchived(userId)).toMatchObject([
          { id: guestId },
        ]);
      }),
    );

    it.effect("archives idempotently, preserving the original archivedAt", () =>
      Effect.gen(function* () {
        yield* setTime(now);

        const guests = yield* Guests;
        const userId = UserId.make(testId(8));
        const guestId = GuestId.make(testId(801));

        yield* insertUsers([{ id: userId }]);
        yield* insertGuests([{ id: guestId, userId }]);

        const first = yield* guests.archive(userId, guestId);
        yield* TestClock.adjust("1 hour");
        const second = yield* guests.archive(userId, guestId);

        expect(first.archivedAt).toEqual(now);
        expect(second.archivedAt).toEqual(now);
      }),
    );

    it.effect("reports archiving another User's Guest as not found", () =>
      Effect.gen(function* () {
        const guests = yield* Guests;
        const owner = UserId.make(testId(9));
        const guestId = GuestId.make(testId(901));
        const other = UserId.make(testId(91));

        yield* insertUsers([{ id: owner }, { id: other }]);
        yield* insertGuests([{ id: guestId, userId: owner }]);

        const error = yield* guests.archive(other, guestId).pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "GuestNotFound",
          guestId,
        });
      }),
    );
  });
});
