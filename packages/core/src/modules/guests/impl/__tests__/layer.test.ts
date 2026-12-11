import { describe, expect, layer } from "@effect/vitest";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Layer, Option, Ref, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { TestClock } from "effect/testing";

import { Database } from "../../../../lib/database/service.js";
import { DatabaseTest } from "../../../../lib/database/testing.js";
import { IdLayer } from "../../../../lib/id/service.js";
import { PhotoUrl } from "../../../../lib/schema.js";
import { exactOptional } from "../../../../lib/utils.js";
import { EventId } from "../../../events/contract/schema.js";
import { eventsTable } from "../../../events/contract/sql.js";
import { Events } from "../../../events/contract/service.js";
import { locationsTable } from "../../../locations/contract/sql.js";
import { UserId } from "../../../users/contract/schema.js";
import { usersTable } from "../../../users/contract/sql.js";
import { visitGuestsTable, visitsTable } from "../../../visits/contract/sql.js";
import {
  GuestArchived,
  GuestLimitReached,
  GuestNotFound,
} from "../../contract/errors.js";
import { CreateGuestInput, GuestId, GuestName } from "../../contract/schema.js";
import { guestsTable } from "../../contract/sql.js";
import { Guests } from "../../contract/service.js";
import { GuestsLayer } from "../layer.js";

const NOW = Date.parse("2026-12-10T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const PHOTO = PhotoUrl.make("https://example.com/guest.png");

/** A unique, valid UUIDv4 for one seeded row. */
const id = (value: number) =>
  `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;

const epochMillis = (dateTime: DateTime.Utc | null) =>
  DateTime.toEpochMillis(Option.getOrThrow(Option.fromNullishOr(dateTime)));

const recordedEventIds = Ref.makeUnsafe<readonly EventId[]>([]);

const EventsTest = Layer.succeed(
  Events,
  Events.of({
    get: () => Effect.die("Events.get is not used by Guests"),
    listByLocation: () =>
      Effect.die("Events.listByLocation is not used by Guests"),
    ensureImplicit: () =>
      Effect.die("Events.ensureImplicit is not used by Guests"),
    cleanupEmptyImplicit: (eventIds) =>
      Ref.update(recordedEventIds, (recorded) => [...recorded, ...eventIds]),
  }),
);

const TestLayer = GuestsLayer.pipe(
  Layer.provideMerge(EventsTest),
  Layer.provideMerge(IdLayer.pipe(Layer.provide(SecureRandom.layerWebCrypto))),
  Layer.provideMerge(DatabaseTest()),
);

const insertUser = (userId: string, email: string) =>
  Effect.gen(function* () {
    const database = yield* Database;

    yield* database
      .insert(usersTable)
      .values({ id: userId, email, name: email });
  });

const insertLocation = (locationId: string) =>
  Effect.gen(function* () {
    const database = yield* Database;

    yield* database.insert(locationsTable).values({
      id: locationId,
      title: `Park ${locationId}`,
      address: null,
      city: "Brookline",
      region: "MA",
      zip: "02446",
      country: "US",
      latitude: 42.3467,
      longitude: -71.1206,
      timezone: "America/New_York",
    });
  });

const insertGuests = (
  rows: readonly {
    readonly id: string;
    readonly userId: string;
    readonly name?: string;
    readonly archivedAt?: Date;
    readonly createdAt?: Date;
  }[],
) =>
  Effect.gen(function* () {
    const database = yield* Database;

    yield* database.insert(guestsTable).values(
      rows.map((guest) => ({
        id: guest.id,
        userId: guest.userId,
        name: guest.name ?? "Guest",
        photo: PHOTO,
        ...exactOptional(guest.archivedAt, (archivedAt) => ({ archivedAt })),
        ...exactOptional(guest.createdAt, (createdAt) => ({ createdAt })),
      })),
    );
  });

const insertGuest = (
  guestId: string,
  userId: string,
  options: {
    readonly name?: string;
    readonly archivedAt?: Date;
    readonly createdAt?: Date;
  } = {},
) => insertGuests([{ id: guestId, userId, ...options }]);

const insertEvent = (eventId: string, locationId: string, startsAt: Date) =>
  Effect.gen(function* () {
    const database = yield* Database;

    yield* database.insert(eventsTable).values({
      id: eventId,
      _tag: "implicit",
      locationId,
      startsAt,
      details: { _tag: "implicit" },
    });
  });

const insertVisit = (
  visitId: string,
  eventId: string,
  userId: string,
  guestIds: readonly string[],
) =>
  Effect.gen(function* () {
    const database = yield* Database;

    yield* database
      .insert(visitsTable)
      .values({ id: visitId, eventId, userId });

    if (guestIds.length > 0) {
      yield* database
        .insert(visitGuestsTable)
        .values(guestIds.map((guestId) => ({ visitId, guestId, userId })));
    }
  });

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

const decodeCreateInput = (name: string) =>
  Schema.decodeEffect(CreateGuestInput)({ name, photo: PHOTO });

describe("Guests", () => {
  layer(TestLayer, { timeout: "60 seconds" })("layer", (it) => {
    it.effect("creates an active Guest and lists it", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const guests = yield* Guests;
        const userId = UserId.make(id(1));
        yield* insertUser(userId, "guests-create@example.com");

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
        yield* insertUser(userId, "guests-order@example.com");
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
        yield* insertUser(userId, "guests-limit@example.com");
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

        expect(error).toBeInstanceOf(GuestLimitReached);
        expect(error).toMatchObject({ limit: 10 });
      }),
    );

    it.effect("updates only the provided fields", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const guests = yield* Guests;
        const userId = UserId.make(id(4));
        yield* insertUser(userId, "guests-update@example.com");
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
        yield* insertUser(owner, "guests-owner@example.com");
        yield* insertUser(other, "guests-other@example.com");
        yield* insertGuest(id(501), owner);

        const error = yield* guests
          .update(other, GuestId.make(id(501)), {
            name: GuestName.make("Hijacked"),
          })
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(GuestNotFound);
      }),
    );

    it.effect("rejects updating an archived Guest", () =>
      Effect.gen(function* () {
        const guests = yield* Guests;
        const userId = UserId.make(id(6));
        yield* insertUser(userId, "guests-archived-update@example.com");
        yield* insertGuest(id(601), userId, { archivedAt: new Date(NOW) });

        const error = yield* guests
          .update(userId, GuestId.make(id(601)), {
            name: GuestName.make("Still here"),
          })
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(GuestArchived);
      }),
    );

    it.effect("archives a Guest, pruning only future Visits", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        yield* Ref.set(recordedEventIds, []);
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

        yield* insertUser(userId, "guests-archive@example.com");
        yield* insertLocation(locationId);
        yield* insertGuests([
          { id: guestId, userId, name: "Target" },
          { id: otherGuestId, userId, name: "Other" },
        ]);
        yield* insertEvent(emptiedEventId, locationId, new Date(NOW + HOUR));
        yield* insertEvent(sharedEventId, locationId, new Date(NOW + 2 * HOUR));
        yield* insertEvent(pastEventId, locationId, new Date(NOW - HOUR));
        yield* insertVisit(emptiedVisitId, emptiedEventId, userId, [guestId]);
        yield* insertVisit(sharedVisitId, sharedEventId, userId, [
          guestId,
          otherGuestId,
        ]);
        yield* insertVisit(pastVisitId, pastEventId, userId, [guestId]);

        const archived = yield* guests.archive(userId, GuestId.make(guestId));

        expect(archived.archivedAt).not.toBeNull();
        expect(epochMillis(archived.archivedAt)).toBe(NOW);

        // The future Visit left with no Guests is deleted and its Event is
        // handed to Events.cleanupEmptyImplicit.
        expect(yield* visitExists(emptiedVisitId)).toBe(false);
        expect(yield* Ref.get(recordedEventIds)).toEqual([
          EventId.make(emptiedEventId),
        ]);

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
        yield* insertUser(userId, "guests-idempotent@example.com");
        yield* insertGuest(id(801), userId);

        const first = yield* guests.archive(userId, GuestId.make(id(801)));
        yield* TestClock.setTime(NOW + HOUR);
        const second = yield* guests.archive(userId, GuestId.make(id(801)));

        expect(epochMillis(first.archivedAt)).toBe(NOW);
        expect(epochMillis(second.archivedAt)).toBe(NOW);
      }),
    );

    it.effect("reports archiving another User's Guest as not found", () =>
      Effect.gen(function* () {
        const guests = yield* Guests;
        const owner = UserId.make(id(9));
        const other = UserId.make(id(91));
        yield* insertUser(owner, "guests-archive-owner@example.com");
        yield* insertUser(other, "guests-archive-other@example.com");
        yield* insertGuest(id(901), owner);

        const error = yield* guests
          .archive(other, GuestId.make(id(901)))
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(GuestNotFound);
      }),
    );
  });
});
