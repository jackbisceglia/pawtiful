import { describe, expect, layer } from "@effect/vitest";
import { eq } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { TestClock } from "effect/testing";

import {
  insertEvents,
  insertGuests,
  insertLocation,
  insertUsers,
  insertVisit,
  testId as id,
  TestLayer,
} from "../../../../__tests__/fixtures.js";
import { Database } from "../../../../lib/database/service.js";
import { PhotoUrl } from "../../../../lib/schema.js";
import { eventsTable } from "../../../events/contract/sql.js";
import { UserId } from "../../../users/contract/schema.js";
import { visitGuestsTable, visitsTable } from "../../../visits/contract/sql.js";
import { CreateGuestInput, GuestId, GuestName } from "../../contract/schema.js";
import { Guests } from "../../contract/service.js";

const NOW = Date.parse("2026-12-10T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const PHOTO = PhotoUrl.make("https://example.com/guest.png");

const insertUser = (userId: string) => insertUsers([{ id: userId }]);
const insertGuest = (
  guestId: string,
  userId: string,
  options: { readonly name?: string; readonly archivedAt?: Date } = {},
) => insertGuests([{ id: guestId, userId, photo: PHOTO, ...options }]);
const insertEvent = (id: string, locationId: string, startsAt: Date) =>
  insertEvents([{ id, locationId, startsAt }]);

const guestIdsOfVisit = (visitId: string) =>
  Effect.gen(function* () {
    const database = yield* Database;

    return yield* database
      .select({ guestId: visitGuestsTable.guestId })
      .from(visitGuestsTable)
      .where(eq(visitGuestsTable.visitId, visitId));
  });

const visitExists = (visitId: string) =>
  Effect.gen(function* () {
    const database = yield* Database;

    const rows = yield* database
      .select({ id: visitsTable.id })
      .from(visitsTable)
      .where(eq(visitsTable.id, visitId));

    return rows.length > 0;
  });

const eventExists = (eventId: string) =>
  Effect.gen(function* () {
    const database = yield* Database;

    const rows = yield* database
      .select({ id: eventsTable.id })
      .from(eventsTable)
      .where(eq(eventsTable.id, eventId));

    return rows.length > 0;
  });

const decodeCreateInput = (name: string) =>
  Schema.decodeEffect(CreateGuestInput)({ name, photo: PHOTO });

describe("Guests", () => {
  layer(TestLayer, { timeout: "60 seconds" })("layer", (it) => {
    it.effect("creates an active Guest and lists it", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const guests = yield* Guests;
        const userId = UserId.make(id(1));
        yield* insertUser(userId);

        const created = yield* guests.create(
          userId,
          yield* decodeCreateInput("  Rex  "),
        );

        // `CreateGuestInput` trims before the Guest reaches the database.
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
        const userId = UserId.make(id(2));
        yield* insertUser(userId);
        yield* insertGuests([
          {
            id: id(201),
            userId,
            name: "Newer",
            createdAt: new Date(NOW),
          },
          {
            id: id(202),
            userId,
            name: "Older",
            createdAt: new Date(NOW - HOUR),
          },
        ]);

        const active = yield* guests.listActive(userId);

        expect(active.map((guest) => guest.name)).toEqual(["Older", "Newer"]);
      }),
    );

    it.effect("caps active Guests at the limit, ignoring archived ones", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const guests = yield* Guests;
        const userId = UserId.make(id(3));
        yield* insertUser(userId);
        yield* insertGuests(
          Array.from({ length: 9 }, (_, index) => ({
            id: id(300 + index),
            userId,
          })),
        );
        yield* insertGuest(id(309), userId, { archivedAt: new Date(NOW) });

        // Nine active plus one archived: the tenth active Guest still fits.
        const tenth = yield* guests.create(
          userId,
          yield* decodeCreateInput("Tenth"),
        );

        expect(tenth.archivedAt).toBeNull();

        const error = yield* guests
          .create(userId, yield* decodeCreateInput("Eleventh"))
          .pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "GuestLimitReached", limit: 10 });
      }),
    );

    it.effect("updates only the provided fields", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const guests = yield* Guests;
        const userId = UserId.make(id(4));
        yield* insertUser(userId);
        yield* insertGuest(id(401), userId, { name: "Rex" });

        const renamed = yield* guests.update(userId, GuestId.make(id(401)), {
          name: GuestName.make("Rexy"),
        });

        expect(renamed.name).toBe("Rexy");
        expect(renamed.photo).toBe(PHOTO);

        const newPhoto = PhotoUrl.make("https://example.com/rexy.png");
        const rephotographed = yield* guests.update(
          userId,
          GuestId.make(id(401)),
          { photo: newPhoto },
        );

        expect(rephotographed.name).toBe("Rexy");
        expect(rephotographed.photo).toBe(newPhoto);

        const unchanged = yield* guests.update(
          userId,
          GuestId.make(id(401)),
          {},
        );

        expect(unchanged).toEqual(rephotographed);
      }),
    );

    it.effect("reports another User's Guest as not found", () =>
      Effect.gen(function* () {
        const guests = yield* Guests;
        const owner = UserId.make(id(5));
        const other = UserId.make(id(51));
        yield* insertUser(owner);
        yield* insertUser(other);
        yield* insertGuest(id(501), owner);

        const error = yield* guests
          .update(other, GuestId.make(id(501)), {
            name: GuestName.make("Hijacked"),
          })
          .pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "GuestNotFound",
          guestId: id(501),
        });
      }),
    );

    it.effect("rejects updating an archived Guest", () =>
      Effect.gen(function* () {
        const guests = yield* Guests;
        const userId = UserId.make(id(6));
        yield* insertUser(userId);
        yield* insertGuest(id(601), userId, { archivedAt: new Date(NOW) });

        const error = yield* guests
          .update(userId, GuestId.make(id(601)), {
            name: GuestName.make("Still here"),
          })
          .pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "GuestArchived",
          guestId: id(601),
        });
      }),
    );

    it.effect("archives a Guest, pruning only future Visits", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const guests = yield* Guests;
        const userId = UserId.make(id(7));
        const locationId = "park-guest07";
        const guestId = id(701);
        const otherGuestId = id(702);
        const emptiedEventId = id(710);
        const sharedEventId = id(711);
        const pastEventId = id(712);
        const emptiedVisitId = id(720);
        const sharedVisitId = id(721);
        const pastVisitId = id(722);

        yield* insertUser(userId);
        yield* insertLocation(locationId);
        yield* insertGuests([
          { id: guestId, userId, name: "Target" },
          { id: otherGuestId, userId, name: "Other" },
        ]);
        yield* insertEvent(emptiedEventId, locationId, new Date(NOW + HOUR));
        yield* insertEvent(sharedEventId, locationId, new Date(NOW + 2 * HOUR));
        yield* insertEvent(pastEventId, locationId, new Date(NOW - HOUR));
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

        const archived = yield* guests.archive(userId, GuestId.make(guestId));

        expect(archived.archivedAt?.epochMilliseconds).toBe(NOW);

        // The future Visit left with no Guests is deleted, and so is its
        // implicit Event once empty.
        expect(yield* visitExists(emptiedVisitId)).toBe(false);
        expect(yield* eventExists(emptiedEventId)).toBe(false);
        expect(yield* eventExists(sharedEventId)).toBe(true);

        // The future Visit with another Guest survives without the target.
        expect(yield* visitExists(sharedVisitId)).toBe(true);
        expect(yield* guestIdsOfVisit(sharedVisitId)).toEqual([
          { guestId: otherGuestId },
        ]);

        // The past Visit is history and stays intact.
        expect(yield* visitExists(pastVisitId)).toBe(true);
        expect(yield* guestIdsOfVisit(pastVisitId)).toEqual([{ guestId }]);

        expect((yield* guests.listActive(userId)).map((g) => g.id)).toEqual([
          GuestId.make(otherGuestId),
        ]);
        expect((yield* guests.listArchived(userId)).map((g) => g.id)).toEqual([
          GuestId.make(guestId),
        ]);
      }),
    );

    it.effect("archives idempotently, preserving the original archivedAt", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const guests = yield* Guests;
        const userId = UserId.make(id(8));
        yield* insertUser(userId);
        yield* insertGuest(id(801), userId);

        const first = yield* guests.archive(userId, GuestId.make(id(801)));
        yield* TestClock.setTime(NOW + HOUR);
        const second = yield* guests.archive(userId, GuestId.make(id(801)));

        expect(first.archivedAt?.epochMilliseconds).toBe(NOW);
        expect(second.archivedAt?.epochMilliseconds).toBe(NOW);
      }),
    );

    it.effect("reports archiving another User's Guest as not found", () =>
      Effect.gen(function* () {
        const guests = yield* Guests;
        const owner = UserId.make(id(9));
        const other = UserId.make(id(91));
        yield* insertUser(owner);
        yield* insertUser(other);
        yield* insertGuest(id(901), owner);

        const error = yield* guests
          .archive(other, GuestId.make(id(901)))
          .pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "GuestNotFound",
          guestId: id(901),
        });
      }),
    );
  });
});
