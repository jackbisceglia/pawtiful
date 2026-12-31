import { describe, expect, layer } from "@effect/vitest";
import { eq, sql } from "drizzle-orm";
import { Effect, Option } from "effect";

import { eventsTable } from "../../../modules/events/contract/sql.js";
import { guestsTable } from "../../../modules/guests/contract/sql.js";
import { locationsTable } from "../../../modules/locations/contract/sql.js";
import { usersTable } from "../../../modules/users/contract/sql.js";
import {
  visitGuestsTable,
  visitsTable,
} from "../../../modules/visits/contract/sql.js";
import { constraintViolation, isConstraintViolation } from "../constraints.js";
import { PostgresErrorCode } from "../errors.js";
import { Database } from "../service.js";
import { DatabaseTest } from "../testing.js";

const userA = "00000000-0000-4000-8000-00000000000a";
const userB = "00000000-0000-4000-8000-00000000000b";
const guestOfB = "00000000-0000-4000-8000-0000000000b1";
const eventId = "00000000-0000-4000-8000-0000000000e1";
const visitOfA = "00000000-0000-4000-8000-0000000000a1";
const locationId = "griggs-park1";
const slot = new Date("2026-12-05T22:00:00.000Z");

const seed = Effect.gen(function* () {
  const database = yield* Database;

  yield* database.insert(usersTable).values([
    { id: userA, email: "a@example.com", name: "A" },
    { id: userB, email: "b@example.com", name: "B" },
  ]);
  yield* database.insert(guestsTable).values({
    id: guestOfB,
    userId: userB,
    name: "Birdie",
    photo: "https://example.com/birdie.png",
  });
  yield* database.insert(locationsTable).values({
    id: locationId,
    title: "Griggs Park",
    address: null,
    city: "Brookline",
    region: "MA",
    zip: "02446",
    country: "US",
    latitude: 42.3467,
    longitude: -71.1206,
    timezone: "America/New_York",
  });
  yield* database.insert(eventsTable).values({
    id: eventId,
    _tag: "implicit",
    locationId,
    startsAt: slot,
    details: { _tag: "implicit" },
  });
  yield* database
    .insert(visitsTable)
    .values({ id: visitOfA, eventId, userId: userA });
});

const violationOf = <A, R>(
  effect: Effect.Effect<A, Parameters<typeof constraintViolation>[0], R>,
) =>
  effect.pipe(
    Effect.flip,
    Effect.map((error) => Option.getOrThrow(constraintViolation(error))),
  );

describe("entity schema migration", () => {
  layer(DatabaseTest(), { timeout: "30 seconds" })("constraints", (it) => {
    it.effect("seeds a consistent graph", () => seed);

    it.effect("reports unique violations with the constraint name", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const error = yield* database
          .insert(usersTable)
          .values({
            id: "00000000-0000-4000-8000-0000000000dd",
            email: "a@example.com",
            name: "Dup",
          })
          .pipe(Effect.flip);

        expect(
          isConstraintViolation(
            error,
            PostgresErrorCode.UniqueViolation,
            "users_email_idx",
          ),
        ).toBe(true);
      }),
    );

    it.effect("rejects a Visit Guest owned by another User", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const violation = yield* violationOf(
          database
            .insert(visitGuestsTable)
            .values({ visitId: visitOfA, guestId: guestOfB, userId: userA }),
        );

        expect(violation).toEqual({
          code: PostgresErrorCode.ForeignKeyViolation,
          constraint: "visit_guests_guest_owner_fk",
        });
      }),
    );

    for (const [reason, details] of [
      ["a missing tag", "{}"],
      ["a null tag", '{"_tag":null}'],
      ["non-object details", "[]"],
      ["a mismatched tag", '{"_tag":"other"}'],
    ] as const) {
      it.effect(`rejects Event details with ${reason}`, () =>
        Effect.gen(function* () {
          const database = yield* Database;
          const violation = yield* violationOf(
            database
              .update(eventsTable)
              .set({ details: sql`${details}::jsonb` })
              .where(eq(eventsTable.id, eventId)),
          );

          expect(violation).toEqual({
            code: PostgresErrorCode.CheckViolation,
            constraint: "events_tag_matches_details_chk",
          });
        }),
      );
    }

    it.effect("accepts Event details with a matching tag", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const rows = yield* database
          .update(eventsTable)
          .set({ details: { _tag: "implicit" } })
          .where(eq(eventsTable.id, eventId))
          .returning({ id: eventsTable.id });

        expect(rows).toEqual([{ id: eventId }]);
      }),
    );

    it.effect("allows one implicit Event per Location slot", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const violation = yield* violationOf(
          database.insert(eventsTable).values({
            id: "00000000-0000-4000-8000-0000000000e2",
            _tag: "implicit",
            locationId,
            startsAt: slot,
            details: { _tag: "implicit" },
          }),
        );

        expect(violation).toEqual({
          code: PostgresErrorCode.UniqueViolation,
          constraint: "events_implicit_location_starts_at_uidx",
        });
      }),
    );

    it.effect("rejects Event start times off the 30-minute grid", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const violation = yield* violationOf(
          database.insert(eventsTable).values({
            id: "00000000-0000-4000-8000-0000000000e3",
            _tag: "implicit",
            locationId,
            startsAt: new Date("2026-12-05T22:15:00.000Z"),
            details: { _tag: "implicit" },
          }),
        );

        expect(violation).toEqual({
          code: PostgresErrorCode.CheckViolation,
          constraint: "events_starts_at_half_hour_chk",
        });
      }),
    );

    it.effect("rejects uppercase emails", () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const violation = yield* violationOf(
          database.insert(usersTable).values({
            id: "00000000-0000-4000-8000-00000000000c",
            email: "C@example.com",
            name: "C",
          }),
        );

        expect(violation).toEqual({
          code: PostgresErrorCode.CheckViolation,
          constraint: "users_email_lowercase_chk",
        });
      }),
    );

    it.effect(
      "protects referenced Guests but cascades deletion of their User",
      () =>
        Effect.gen(function* () {
          const database = yield* Database;
          const visitId = "00000000-0000-4000-8000-0000000000b2";
          yield* database
            .insert(visitsTable)
            .values({ id: visitId, eventId, userId: userB });
          yield* database
            .insert(visitGuestsTable)
            .values({ visitId, guestId: guestOfB, userId: userB });
          const violation = yield* violationOf(
            database.delete(guestsTable).where(eq(guestsTable.id, guestOfB)),
          );
          expect(violation.constraint).toBe("visit_guests_guest_owner_fk");
          yield* database.delete(usersTable).where(eq(usersTable.id, userB));
          expect(
            yield* database.$count(guestsTable, eq(guestsTable.userId, userB)),
          ).toBe(0);
          expect(
            yield* database.$count(visitsTable, eq(visitsTable.userId, userB)),
          ).toBe(0);
          expect(
            yield* database.$count(
              visitGuestsTable,
              eq(visitGuestsTable.userId, userB),
            ),
          ).toBe(0);
        }),
    );
  });
});
