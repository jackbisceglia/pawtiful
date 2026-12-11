import { describe, expect, layer } from "@effect/vitest";
import { and, eq } from "drizzle-orm";
import { DateTime, Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";

import { Database } from "../../../../lib/database/service.js";
import { DatabaseTest } from "../../../../lib/database/testing.js";
import { IdLayer } from "../../../../lib/id/service.js";
import { guestsTable } from "../../../guests/contract/sql.js";
import { LocationNotFound } from "../../../locations/contract/errors.js";
import { LocationId } from "../../../locations/contract/schema.js";
import { locationsTable } from "../../../locations/contract/sql.js";
import { UserId } from "../../../users/contract/schema.js";
import { usersTable } from "../../../users/contract/sql.js";
import { visitGuestsTable, visitsTable } from "../../../visits/contract/sql.js";
import { EventNotFound } from "../../contract/errors.js";
import { EventId } from "../../contract/schema.js";
import { Events } from "../../contract/service.js";
import { eventsTable } from "../../contract/sql.js";
import { EventsLayer, scheduleQuery } from "../layer.js";

const TestLayer = EventsLayer.pipe(
  Layer.provideMerge(DatabaseTest()),
  Layer.provide(IdLayer),
  Layer.provide(SecureRandom.layerWebCrypto),
);

class TransactionAborted extends Schema.TaggedError<
  TransactionAborted,
  { readonly brand: unique symbol }
>()("TransactionAborted", {}) {}

const insertLocation = (id: LocationId) =>
  Effect.gen(function* () {
    const database = yield* Database;
    yield* database.insert(locationsTable).values({
      id,
      title: `Park ${id}`,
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

const insertUser = (values: {
  readonly id: UserId;
  readonly name: string;
  readonly image: string | null;
}) =>
  Effect.gen(function* () {
    const database = yield* Database;
    yield* database.insert(usersTable).values({
      id: values.id,
      email: `${values.id}@example.com`,
      name: values.name,
      image: values.image,
    });
  });

const slot = (iso: string) => DateTime.makeUnsafe(iso);

const eventRowsAt = (locationId: LocationId, startsAt: Date) =>
  Effect.gen(function* () {
    const database = yield* Database;
    return yield* database
      .select()
      .from(eventsTable)
      .where(
        and(
          eq(eventsTable.locationId, locationId),
          eq(eventsTable.startsAt, startsAt),
        ),
      );
  });

describe("Events", () => {
  layer(TestLayer, { timeout: "30 seconds" })("EventsLayer", (it) => {
    it.effect("creates the implicit Event once and returns it on repeat", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const events = yield* Events;
        const locationId = LocationId.make("ensure-park1");
        yield* insertLocation(locationId);

        const startsAt = slot("2026-02-01T10:00:00.000Z");
        const first = yield* events.ensureImplicit(locationId, startsAt);
        const second = yield* events.ensureImplicit(locationId, startsAt);

        expect(second.id).toBe(first.id);
        expect(first._tag).toBe("implicit");
        expect(first.details).toEqual({ _tag: "implicit" });
        expect(DateTime.toDate(first.startsAt).toISOString()).toBe(
          "2026-02-01T10:00:00.000Z",
        );

        const rows = yield* database
          .select()
          .from(eventsTable)
          .where(eq(eventsTable.locationId, locationId));
        expect(rows).toHaveLength(1);
        expect(rows[0]?.id).toBe(first.id);
      }),
    );

    it.effect("keeps one row under concurrent ensureImplicit calls", () =>
      Effect.gen(function* () {
        const events = yield* Events;
        const locationId = LocationId.make("concur-park1");
        yield* insertLocation(locationId);

        const startsAt = slot("2026-02-01T11:00:00.000Z");
        // PGlite exposes a single session, so these serialize rather than race;
        // the assertion still covers the ON CONFLICT path end to end.
        const { first, second } = yield* Effect.all(
          {
            first: events.ensureImplicit(locationId, startsAt),
            second: events.ensureImplicit(locationId, startsAt),
          },
          { concurrency: 2 },
        );

        expect(second.id).toBe(first.id);

        const rows = yield* eventRowsAt(locationId, DateTime.toDate(startsAt));
        expect(rows).toHaveLength(1);
      }),
    );

    it.effect("fails with LocationNotFound when the Location is missing", () =>
      Effect.gen(function* () {
        const events = yield* Events;

        const error = yield* events
          .ensureImplicit(
            LocationId.make("missing-park"),
            slot("2026-02-01T12:00:00.000Z"),
          )
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(LocationNotFound);
        expect(error._tag).toBe("LocationNotFound");
      }),
    );

    it.effect("gets an Event and fails with EventNotFound when missing", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const events = yield* Events;
        const locationId = LocationId.make("get-park0001");
        yield* insertLocation(locationId);

        const eventId = EventId.make("00000000-0000-4000-8000-00000000e001");
        yield* database.insert(eventsTable).values({
          id: eventId,
          _tag: "implicit",
          locationId,
          startsAt: new Date("2026-02-01T13:00:00.000Z"),
          details: { _tag: "implicit" },
        });

        const event = yield* events.get(eventId);
        expect(event.id).toBe(eventId);
        expect(event.locationId).toBe(locationId);
        expect(DateTime.toDate(event.startsAt).toISOString()).toBe(
          "2026-02-01T13:00:00.000Z",
        );

        const missing = EventId.make("00000000-0000-4000-8000-00000000e099");
        const error = yield* events.get(missing).pipe(Effect.flip);
        expect(error).toBeInstanceOf(EventNotFound);
        expect(error._tag).toBe("EventNotFound");
      }),
    );

    it.effect("lists Events in [from, to) with public Users and Guests", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const events = yield* Events;
        const locationId = LocationId.make("list-park001");
        yield* insertLocation(locationId);

        const userId = UserId.make("00000000-0000-4000-8000-00000000a001");
        yield* insertUser({
          id: userId,
          name: "Alice",
          image: "https://example.com/alice.png",
        });

        yield* database.insert(guestsTable).values([
          {
            id: "00000000-0000-4000-8000-00000000b001",
            userId,
            name: "Rex",
            photo: "https://example.com/rex.png",
            archivedAt: new Date("2026-01-15T00:00:00.000Z"),
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          },
          {
            id: "00000000-0000-4000-8000-00000000b002",
            userId,
            name: "Milo",
            photo: "https://example.com/milo.png",
            createdAt: new Date("2026-01-01T00:00:01.000Z"),
          },
        ]);

        const beforeId = EventId.make("00000000-0000-4000-8000-00000000e100");
        const firstId = EventId.make("00000000-0000-4000-8000-00000000e101");
        const secondId = EventId.make("00000000-0000-4000-8000-00000000e102");
        const afterId = EventId.make("00000000-0000-4000-8000-00000000e103");
        yield* database.insert(eventsTable).values([
          {
            id: beforeId,
            _tag: "implicit",
            locationId,
            startsAt: new Date("2026-02-01T09:45:00.000Z"),
            details: { _tag: "implicit" },
          },
          {
            id: firstId,
            _tag: "implicit",
            locationId,
            startsAt: new Date("2026-02-01T10:00:00.000Z"),
            details: { _tag: "implicit" },
          },
          {
            id: secondId,
            _tag: "implicit",
            locationId,
            startsAt: new Date("2026-02-01T10:30:00.000Z"),
            details: { _tag: "implicit" },
          },
          {
            id: afterId,
            _tag: "implicit",
            locationId,
            startsAt: new Date("2026-02-01T11:00:00.000Z"),
            details: { _tag: "implicit" },
          },
        ]);

        const visitId = "00000000-0000-4000-8000-00000000c001";
        yield* database.insert(visitsTable).values({
          id: visitId,
          eventId: firstId,
          userId,
        });
        yield* database.insert(visitGuestsTable).values([
          {
            visitId,
            guestId: "00000000-0000-4000-8000-00000000b001",
            userId,
          },
          {
            visitId,
            guestId: "00000000-0000-4000-8000-00000000b002",
            userId,
          },
        ]);

        const schedule = yield* events.listByLocation(locationId, {
          from: slot("2026-02-01T10:00:00.000Z"),
          to: slot("2026-02-01T11:00:00.000Z"),
        });

        expect(schedule.map((event) => event.id)).toEqual([firstId, secondId]);
        expect(schedule[1]?.visits).toEqual([]);

        const attendee = schedule[0]?.visits[0];
        expect(attendee).toBeDefined();
        expect(attendee?.visitId).toBe(visitId);
        expect(attendee?.user).toEqual({
          id: userId,
          displayName: "Alice",
          photo: "https://example.com/alice.png",
        });
        expect("email" in (attendee?.user ?? {})).toBe(false);
        expect(attendee?.guests).toEqual([
          {
            id: "00000000-0000-4000-8000-00000000b001",
            name: "Rex",
            photo: "https://example.com/rex.png",
          },
          {
            id: "00000000-0000-4000-8000-00000000b002",
            name: "Milo",
            photo: "https://example.com/milo.png",
          },
        ]);
      }),
    );

    it.effect("returns [] for a Location with no Events in the window", () =>
      Effect.gen(function* () {
        const events = yield* Events;
        const locationId = LocationId.make("empty-park01");
        yield* insertLocation(locationId);

        const schedule = yield* events.listByLocation(locationId, {
          from: slot("2026-02-01T10:00:00.000Z"),
          to: slot("2026-02-01T11:00:00.000Z"),
        });

        expect(schedule).toEqual([]);
      }),
    );

    it.effect("fails listByLocation with LocationNotFound", () =>
      Effect.gen(function* () {
        const events = yield* Events;

        const error = yield* events
          .listByLocation(LocationId.make("missing-lst0"), {
            from: slot("2026-02-01T10:00:00.000Z"),
            to: slot("2026-02-01T11:00:00.000Z"),
          })
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(LocationNotFound);
        expect(error._tag).toBe("LocationNotFound");
      }),
    );

    it.effect("lists the schedule as a single SQL statement", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const query = scheduleQuery(database, LocationId.make("empty-park01"), {
          from: slot("2026-02-01T10:00:00.000Z"),
          to: slot("2026-02-01T11:00:00.000Z"),
        });

        const { sql: statement } = query.toSQL();
        const statements = statement
          .split(";")
          .filter((part) => part.trim().length > 0);

        expect(statements).toHaveLength(1);
        expect(statement).toContain("locations");
        expect(statement).toContain("events");
        expect(statement).toContain("visits");
        expect(statement).toContain("guests");
      }),
    );

    it.effect("deletes only empty implicit Events", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const events = yield* Events;
        const locationId = LocationId.make("cleanup-park");
        yield* insertLocation(locationId);

        const emptyId = EventId.make("00000000-0000-4000-8000-00000000e201");
        const occupiedId = EventId.make("00000000-0000-4000-8000-00000000e202");
        const untargetedId = EventId.make(
          "00000000-0000-4000-8000-00000000e203",
        );
        const userId = UserId.make("00000000-0000-4000-8000-00000000a201");

        yield* insertUser({ id: userId, name: "Bea", image: null });
        yield* database.insert(eventsTable).values([
          {
            id: emptyId,
            _tag: "implicit",
            locationId,
            startsAt: new Date("2026-02-01T14:00:00.000Z"),
            details: { _tag: "implicit" },
          },
          {
            id: occupiedId,
            _tag: "implicit",
            locationId,
            startsAt: new Date("2026-02-01T14:15:00.000Z"),
            details: { _tag: "implicit" },
          },
          {
            id: untargetedId,
            _tag: "implicit",
            locationId,
            startsAt: new Date("2026-02-01T14:30:00.000Z"),
            details: { _tag: "implicit" },
          },
        ]);
        yield* database.insert(visitsTable).values({
          id: "00000000-0000-4000-8000-00000000c201",
          eventId: occupiedId,
          userId,
        });

        yield* events.cleanupEmptyImplicit([]);
        yield* events.cleanupEmptyImplicit([emptyId, occupiedId]);

        const remaining = yield* database
          .select()
          .from(eventsTable)
          .where(eq(eventsTable.locationId, locationId));

        expect(remaining.map((row) => row.id).sort()).toEqual(
          [occupiedId, untargetedId].sort(),
        );
      }),
    );

    it.effect("rolls back inside a failing outer transaction", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const events = yield* Events;
        const locationId = LocationId.make("tx-park00001");
        yield* insertLocation(locationId);

        const userId = UserId.make("00000000-0000-4000-8000-00000000a301");
        yield* insertUser({ id: userId, name: "Cleo", image: null });

        const visitId = "00000000-0000-4000-8000-00000000c301";

        const error = yield* database
          .transaction((tx) =>
            Effect.gen(function* () {
              const empty = yield* events.ensureImplicit(
                locationId,
                slot("2026-02-01T15:00:00.000Z"),
              );
              const occupied = yield* events.ensureImplicit(
                locationId,
                slot("2026-02-01T15:15:00.000Z"),
              );
              yield* tx.insert(visitsTable).values({
                id: visitId,
                eventId: occupied.id,
                userId,
              });

              yield* events.cleanupEmptyImplicit([empty.id, occupied.id]);

              return yield* new TransactionAborted();
            }),
          )
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(TransactionAborted);

        const eventRows = yield* database
          .select()
          .from(eventsTable)
          .where(eq(eventsTable.locationId, locationId));
        expect(eventRows).toEqual([]);

        const visitRows = yield* database
          .select()
          .from(visitsTable)
          .where(eq(visitsTable.id, visitId));
        expect(visitRows).toEqual([]);
      }),
    );
  });
});
