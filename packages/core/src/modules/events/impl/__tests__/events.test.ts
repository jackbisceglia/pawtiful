import { describe, expect, layer } from "@effect/vitest";
import { DateTime, Effect, Predicate, Schema, Tracer } from "effect";

import {
  insertEvents,
  insertGuests,
  insertLocation,
  insertUsers,
  insertVisit,
  testId,
  TestLayer,
} from "../../../../__tests__/fixtures.js";
import { Database } from "../../../../lib/database/service.js";
import { QuarterHourUtcFromString } from "../../../../lib/schema.js";
import { LocationId } from "../../../locations/contract/schema.js";
import { UserId } from "../../../users/contract/schema.js";
import { visitsTable } from "../../../visits/contract/sql.js";
import { EventId, EventTimeRange } from "../../contract/schema.js";
import { Events } from "../../contract/service.js";

const slot = Schema.decodeUnknownSync(QuarterHourUtcFromString);
const range = Schema.decodeSync(EventTimeRange)({
  from: "2026-02-01T10:00:00.000Z",
  to: "2026-02-01T11:00:00.000Z",
});

const onFeb1 = (time: string) => slot(`2026-02-01T${time}:00.000Z`);

const eventIdsAt = Effect.fnUntraced(function* (locationId: LocationId) {
  const database = yield* Database;
  const rows = yield* database.query.eventsTable.findMany({
    where: { locationId },
    columns: { id: true },
    orderBy: { startsAt: "asc" },
  });

  return rows.map((row) => row.id);
});

const withDatabaseOperations = Effect.fnUntraced(function* <A, E, R>(
  effect: Effect.Effect<A, E, R>,
) {
  const spans: Tracer.NativeSpan[] = [];
  const tracer = Tracer.make({
    span(options) {
      const span = new Tracer.NativeSpan(options);
      spans.push(span);
      return span;
    },
  });

  const result = yield* effect.pipe(Effect.withTracer(tracer));
  const operations = spans
    .map(
      (span) =>
        span.attributes.get("db.query.text") ??
        span.attributes.get("db.operation.name"),
    )
    .filter(Predicate.isString);

  return { result, operations };
});

describe("Events", () => {
  layer(TestLayer, { timeout: "30 seconds" })("EventsLayer", (it) => {
    it.effect("creates the implicit Event once and returns it on repeat", () =>
      Effect.gen(function* () {
        const events = yield* Events;
        const locationId = LocationId.make("ensure-park1");
        yield* insertLocation(locationId);

        const startsAt = onFeb1("10:00");
        const first = yield* events.getOrCreateImplicit(locationId, startsAt);
        const second = yield* events.getOrCreateImplicit(locationId, startsAt);

        expect(second.id).toBe(first.id);
        expect(first).toMatchObject({
          _tag: "implicit",
          locationId,
          startsAt,
          details: { _tag: "implicit" },
        });
        expect(yield* eventIdsAt(locationId)).toEqual([first.id]);
      }),
    );

    it.effect("fails with LocationNotFound when the Location is missing", () =>
      Effect.gen(function* () {
        const events = yield* Events;
        const locationId = LocationId.make("missing-park");

        const error = yield* events
          .getOrCreateImplicit(locationId, onFeb1("12:00"))
          .pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "LocationNotFound", locationId });
      }),
    );

    it.effect("gets an Event and fails with EventNotFound when missing", () =>
      Effect.gen(function* () {
        const events = yield* Events;
        const locationId = LocationId.make("get-park0001");
        const eventId = EventId.make(testId(0xe001));
        yield* insertLocation(locationId);
        yield* insertEvents([
          {
            id: eventId,
            locationId,
            startsAt: onFeb1("13:00"),
          },
        ]);

        expect(yield* events.get(eventId)).toMatchObject({
          id: eventId,
          locationId,
          startsAt: onFeb1("13:00"),
        });

        const missing = EventId.make(testId(0xe099));
        expect(yield* events.get(missing).pipe(Effect.flip)).toMatchObject({
          _tag: "EventNotFound",
          eventId: missing,
        });
      }),
    );

    it.effect("lists Events in [from, to) with public Users and Guests", () =>
      Effect.gen(function* () {
        const events = yield* Events;
        const locationId = LocationId.make("list-park001");
        const userId = UserId.make(testId(0xa001));
        const rex = testId(0xb001);
        const milo = testId(0xb002);
        const firstId = EventId.make(testId(0xe101));
        const secondId = EventId.make(testId(0xe102));
        const visitId = testId(0xc001);

        yield* insertLocation(locationId);
        yield* insertUsers([
          { id: userId, name: "Alice", image: "https://example.com/alice.png" },
        ]);
        yield* insertGuests([
          {
            id: rex,
            userId,
            name: "Rex",
            photo: "https://example.com/rex.png",
            archivedAt: DateTime.makeUnsafe("2026-01-15T00:00:00.000Z"),
            createdAt: DateTime.makeUnsafe("2026-01-01T00:00:00.000Z"),
          },
          {
            id: milo,
            userId,
            name: "Milo",
            photo: "https://example.com/milo.png",
            createdAt: DateTime.makeUnsafe("2026-01-01T00:00:01.000Z"),
          },
        ]);
        yield* insertEvents([
          { id: testId(0xe100), locationId, startsAt: onFeb1("09:45") },
          { id: firstId, locationId, startsAt: onFeb1("10:00") },
          { id: secondId, locationId, startsAt: onFeb1("10:30") },
          { id: testId(0xe103), locationId, startsAt: onFeb1("11:00") },
        ]);
        yield* insertVisit({
          id: visitId,
          eventId: firstId,
          userId,
          guestIds: [rex, milo],
        });

        const schedule = yield* events.listByLocation(locationId, range);

        expect(schedule.map((event) => event.id)).toEqual([firstId, secondId]);
        expect(schedule[1]?.visits).toEqual([]);
        expect(schedule[0]?.visits).toMatchObject([
          {
            visitId,
            guests: [
              { id: rex, name: "Rex", photo: "https://example.com/rex.png" },
              { id: milo, name: "Milo", photo: "https://example.com/milo.png" },
            ],
          },
        ]);
        expect(schedule[0]?.visits[0]?.user).toEqual({
          id: userId,
          displayName: "Alice",
          photo: "https://example.com/alice.png",
        });
      }),
    );

    it.effect("reads the schedule in one statement", () =>
      Effect.gen(function* () {
        const events = yield* Events;
        const locationId = LocationId.make("one-stmt-prk");
        yield* insertLocation(locationId);

        const { result, operations } = yield* withDatabaseOperations(
          events.listByLocation(locationId, range),
        );

        expect(result).toEqual([]);
        expect(operations).toHaveLength(1);
      }),
    );

    it.effect("fails listByLocation with LocationNotFound", () =>
      Effect.gen(function* () {
        const events = yield* Events;
        const locationId = LocationId.make("missing-lst0");

        const error = yield* events
          .listByLocation(locationId, range)
          .pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "LocationNotFound", locationId });
      }),
    );

    it.effect(
      "locks and deletes empty implicit Events in one standalone transaction",
      () =>
        Effect.gen(function* () {
          const events = yield* Events;
          const locationId = LocationId.make("cleanup-park");
          const userId = testId(0xa201);
          const emptyId = EventId.make(testId(0xe201));
          const occupiedId = EventId.make(testId(0xe202));
          const untargetedId = EventId.make(testId(0xe203));

          yield* insertLocation(locationId);
          yield* insertUsers([{ id: userId }]);
          yield* insertEvents([
            { id: emptyId, locationId, startsAt: onFeb1("14:00") },
            { id: occupiedId, locationId, startsAt: onFeb1("14:15") },
            { id: untargetedId, locationId, startsAt: onFeb1("14:30") },
          ]);
          yield* insertVisit({
            id: testId(0xc201),
            eventId: occupiedId,
            userId,
            guestIds: [],
          });

          yield* events.cleanupEmptyImplicit([]);
          const { operations } = yield* withDatabaseOperations(
            events.cleanupEmptyImplicit([emptyId, occupiedId]),
          );

          expect(operations).toEqual([
            "BEGIN",
            expect.stringMatching(/select .*for update/i),
            expect.stringMatching(/delete from/i),
            "COMMIT",
          ]);

          expect(yield* eventIdsAt(locationId)).toEqual([
            occupiedId,
            untargetedId,
          ]);
        }),
    );

    it.effect("rolls back with the caller's transaction", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const events = yield* Events;
        const locationId = LocationId.make("tx-park00001");
        const userId = testId(0xa301);
        yield* insertLocation(locationId);
        yield* insertUsers([{ id: userId }]);

        const empty = yield* events.getOrCreateImplicit(
          locationId,
          onFeb1("15:00"),
        );

        const error = yield* database
          .transaction(() =>
            Effect.gen(function* () {
              const occupied = yield* events.getOrCreateImplicit(
                locationId,
                onFeb1("15:15"),
              );
              yield* database.insert(visitsTable).values({
                id: testId(0xc301),
                eventId: occupied.id,
                userId,
              });
              yield* events.cleanupEmptyImplicit([empty.id, occupied.id]);

              expect(yield* eventIdsAt(locationId)).toEqual([occupied.id]);
              return yield* Effect.fail("rollback");
            }),
          )
          .pipe(Effect.flip);

        expect(error).toBe("rollback");
        expect(yield* eventIdsAt(locationId)).toEqual([empty.id]);
      }),
    );
  });
});
