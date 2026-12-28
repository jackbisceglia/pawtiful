import { fileURLToPath } from "node:url";

import { describe, expect, layer } from "@effect/vitest";
import { eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/effect-postgres/migrator";
import { Effect, Fiber, Latch, Layer, Redacted, Schema } from "effect";

import {
  insertEvents,
  insertGuests,
  insertLocation,
  insertUsers,
  testId,
  TestServices,
} from "../../../../__tests__/fixtures.js";
import { Database } from "../../../../lib/database/service.js";
import { HalfHourUtcFromString } from "../../../../lib/schema.js";
import { EventId } from "../../../events/contract/schema.js";
import { Events } from "../../../events/contract/service.js";
import { eventsTable } from "../../../events/contract/sql.js";
import { GuestId } from "../../../guests/contract/schema.js";
import { Guests } from "../../../guests/contract/service.js";
import { LocationId } from "../../../locations/contract/schema.js";
import { UserId } from "../../../users/contract/schema.js";
import { Visits } from "../../contract/service.js";
import { visitsTable } from "../../contract/sql.js";

const url = process.env.PAWTIFUL_TEST_POSTGRES_URL;
const schema = `visits_${crypto.randomUUID().replaceAll("-", "")}`;
const userA = UserId.make(testId(1));
const userB = UserId.make(testId(2));
const guestA = GuestId.make(testId(3));
const guestB = GuestId.make(testId(4));
const other = GuestId.make(testId(5));
const locationId = LocationId.make("griggs-park1");
const at = Schema.decodeUnknownSync(HalfHourUtcFromString);
// The TestClock starts at the Unix epoch, inside the first slot.
const early = { locationId, startsAt: at("1970-01-01T00:00:00.000Z") };
const late = { locationId, startsAt: at("1970-01-01T00:30:00.000Z") };

const Postgres = Database.layer(Effect.succeed(Redacted.make(url ?? "")), {
  applicationName: schema,
  startupParameters: {
    search_path: schema,
    lock_timeout: "5s",
  },
  maxConnections: 3,
  prepare: false,
});

const Fixtures = Layer.effectDiscard(
  Effect.gen(function* () {
    const database = yield* Database;
    yield* Effect.acquireRelease(
      database.execute(sql`create schema ${sql.identifier(schema)}`),
      () =>
        database
          .execute(sql`drop schema ${sql.identifier(schema)} cascade`)
          .pipe(Effect.orDie),
    );
    yield* migrate(database, {
      migrationsFolder: fileURLToPath(
        new URL("../../../../../migrations", import.meta.url),
      ),
      migrationsSchema: schema,
    });
    yield* insertUsers([{ id: userA }, { id: userB }]);
    yield* insertGuests([
      { id: guestA, userId: userA },
      { id: other, userId: userA },
      { id: guestB, userId: userB },
    ]);
    yield* insertLocation(locationId);
  }),
).pipe(Layer.provideMerge(TestServices), Layer.provideMerge(Postgres));

// Fork outside the holding transaction so each worker reserves its own connection.
const whileLocked = Effect.fnUntraced(function* <A, E, E2, E3>(
  lock: Effect.Effect<unknown, E>,
  workers: readonly Effect.Effect<A, E2>[],
  beforeCommit: Effect.Effect<unknown, E3>,
) {
  const database = yield* Database;
  const start = yield* Latch.make();
  const fiber = yield* start
    .whenOpen(Effect.all(workers, { concurrency: "unbounded" }))
    .pipe(Effect.forkScoped);

  yield* database.transaction(() =>
    Effect.gen(function* () {
      yield* lock;
      yield* start.open;
      const blocked = database
        .execute<{ count: number }>(
          sql`
            select pg_stat_clear_snapshot(), count(*)::int as count
            from pg_stat_activity
            where application_name = ${schema} and cardinality(pg_blocking_pids(pid)) > 0
          `,
        )
        .pipe(
          Effect.repeat({
            until: (result) => result.rows[0]?.count === workers.length,
          }),
        );
      yield* Effect.raceFirst(blocked, Fiber.join(fiber));
      yield* beforeCommit;
    }),
  );
  return yield* Fiber.join(fiber);
});

describe.skipIf(!url)(
  "Visit concurrency (PostgreSQL)",
  { timeout: 15_000 },
  () => {
    layer(Fixtures, { buildPerTest: true })((it) => {
      it.effect("archiving both Guests cancels the empty Visit and Event", () =>
        Effect.gen(function* () {
          const database = yield* Database;
          const guests = yield* Guests;
          const visits = yield* Visits;
          yield* visits.schedule(userA, { ...late, guestIds: [guestA, other] });
          yield* whileLocked(
            guests.archive(userA, guestA),
            [guests.archive(userA, other)],
            Effect.void,
          );
          expect(yield* database.$count(visitsTable)).toBe(0);
          expect(yield* database.$count(eventsTable)).toBe(0);
          expect(yield* guests.listActive(userA)).toEqual([]);
        }),
      );

      it.effect(
        "a move waiting on archive rechecks the current Visit's Guests",
        () =>
          Effect.gen(function* () {
            const guests = yield* Guests;
            const visits = yield* Visits;
            const visit = yield* visits.schedule(userA, {
              ...early,
              guestIds: [guestA],
            });
            const [error] = yield* whileLocked(
              guests.archive(userA, guestA),
              [visits.reschedule(userA, visit.id, late).pipe(Effect.flip)],
              Effect.void,
            );
            expect(error).toMatchObject({
              _tag: "VisitGuestsInvalid",
              guestIds: [guestA],
            });
            expect(yield* visits.get(userA, visit.id)).toEqual(visit);
          }),
      );

      it.effect(
        "scheduling retries if the last attendee cancels after the insert conflict",
        () =>
          Effect.gen(function* () {
            const database = yield* Database;
            const visits = yield* Visits;
            const host = yield* visits.schedule(userA, {
              ...early,
              guestIds: [guestA],
            });
            const [next] = yield* whileLocked(
              database.select().from(eventsTable).for("update"),
              [visits.schedule(userB, { ...early, guestIds: [guestB] })],
              visits.cancel(userA, host.id),
            );
            expect(next?.eventId).not.toBe(host.eventId);
            expect(yield* visits.listUpcoming(userB)).toMatchObject([next]);
            expect(yield* database.$count(eventsTable)).toBe(1);
          }),
      );

      it.effect(
        "joining a specific Event lost to cancellation reports EventNotFound",
        () =>
          Effect.gen(function* () {
            const database = yield* Database;
            const visits = yield* Visits;
            const host = yield* visits.schedule(userA, {
              ...early,
              guestIds: [guestA],
            });
            const [error] = yield* whileLocked(
              database.select().from(eventsTable).for("update"),
              [
                visits
                  .joinEvent(userB, {
                    eventId: host.eventId,
                    guestIds: [guestB],
                  })
                  .pipe(Effect.flip),
              ],
              visits.cancel(userA, host.id),
            );
            expect(error).toMatchObject({
              _tag: "EventNotFound",
              eventId: host.eventId,
            });
            expect(yield* database.$count(visitsTable)).toBe(0);
          }),
      );

      it.effect(
        "cleanup waits for a joining User and keeps the shared Event",
        () =>
          Effect.gen(function* () {
            const database = yield* Database;
            const visits = yield* Visits;
            const host = yield* visits.schedule(userA, {
              ...early,
              guestIds: [guestA],
            });
            yield* whileLocked(
              visits.joinEvent(userB, {
                eventId: host.eventId,
                guestIds: [guestB],
              }),
              [visits.cancel(userA, host.id)],
              Effect.void,
            );
            expect(yield* visits.listUpcoming(userB)).toMatchObject([
              { eventId: host.eventId, guestIds: [guestB] },
            ]);
            expect(yield* database.$count(visitsTable)).toBe(1);
          }),
      );

      it.effect(
        "a move retries when its destination disappears after locking the source",
        () =>
          Effect.gen(function* () {
            const database = yield* Database;
            const visits = yield* Visits;
            // Make the source sort first so the move holds it while waiting for the destination.
            const source = EventId.make(testId(10));
            const destination = EventId.make(testId(11));
            yield* insertEvents([
              { id: source, ...early },
              { id: destination, ...late },
            ]);
            const moving = yield* visits.joinEvent(userA, {
              eventId: source,
              guestIds: [guestA],
            });
            const leaving = yield* visits.joinEvent(userB, {
              eventId: destination,
              guestIds: [guestB],
            });
            const [moved] = yield* whileLocked(
              database
                .select()
                .from(eventsTable)
                .where(eq(eventsTable.id, destination))
                .for("update"),
              [visits.reschedule(userA, moving.id, late)],
              visits.cancel(userB, leaving.id),
            );
            expect(moved?.eventId).not.toBe(destination);
            expect(yield* visits.listUpcoming(userA)).toMatchObject([
              { id: moving.id, event: late },
            ]);
            expect(yield* database.$count(eventsTable)).toBe(1);
          }),
      );

      it.effect("opposite moves lock both Events in the same order", () =>
        Effect.gen(function* () {
          const database = yield* Database;
          const visits = yield* Visits;
          const a = yield* visits.schedule(userA, {
            ...early,
            guestIds: [guestA],
          });
          const b = yield* visits.schedule(userB, {
            ...late,
            guestIds: [guestB],
          });
          // KEY SHARE blocks the ordered FOR UPDATE while allowing the old FOR SHARE.
          yield* whileLocked(
            database.select().from(eventsTable).for("key share"),
            [
              visits.reschedule(userA, a.id, late),
              visits.reschedule(userB, b.id, early),
            ],
            Effect.void,
          );
          expect(yield* visits.listUpcoming(userA)).toMatchObject([
            { id: a.id, event: late },
          ]);
          expect(yield* visits.listUpcoming(userB)).toMatchObject([
            { id: b.id, event: early },
          ]);
          expect(yield* database.$count(eventsTable)).toBe(2);
        }),
      );

      it.effect(
        "overlapping cleanups lock in ID order regardless of heap or input order",
        () =>
          Effect.gen(function* () {
            const database = yield* Database;
            const events = yield* Events;
            const first = EventId.make(testId(10));
            const second = EventId.make(testId(11));
            yield* insertEvents([
              { id: second, ...late },
              { id: first, ...early },
            ]);
            yield* whileLocked(
              database
                .select()
                .from(eventsTable)
                .where(eq(eventsTable.id, first))
                .for("update"),
              [
                events.cleanupEmptyImplicit([first, second]),
                events.cleanupEmptyImplicit([second, first]),
              ],
              database
                .select()
                .from(eventsTable)
                .where(eq(eventsTable.id, second))
                .for("update", { noWait: true }),
            );
            expect(yield* database.$count(eventsTable)).toBe(0);
          }),
      );
    });
  },
);
