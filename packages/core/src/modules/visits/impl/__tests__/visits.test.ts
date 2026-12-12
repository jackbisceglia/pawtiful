import { describe, expect, layer } from "@effect/vitest";
import { and, eq } from "drizzle-orm";
import { DateTime, Effect, Layer } from "effect";
import { SecureRandom } from "effect/crypto";
import { TestClock } from "effect/testing";

import { Database } from "../../../../lib/database/service.js";
import { DatabaseTest } from "../../../../lib/database/testing.js";
import { IdLayer } from "../../../../lib/id/service.js";
import { EventNotFound } from "../../../events/contract/errors.js";
import type { EventId } from "../../../events/contract/schema.js";
import { eventsTable } from "../../../events/contract/sql.js";
import type { GuestId } from "../../../guests/contract/schema.js";
import { guestsTable } from "../../../guests/contract/sql.js";
import { LocationNotFound } from "../../../locations/contract/errors.js";
import type { LocationId } from "../../../locations/contract/schema.js";
import { locationsTable } from "../../../locations/contract/sql.js";
import type { UserId } from "../../../users/contract/schema.js";
import { usersTable } from "../../../users/contract/sql.js";
import {
  VisitAlreadyExists,
  VisitAlreadyPassed,
  VisitGuestsInvalid,
  VisitNotFound,
} from "../../contract/errors.js";
import type { VisitId } from "../../contract/schema.js";
import { Visits } from "../../contract/service.js";
import { visitGuestsTable, visitsTable } from "../../contract/sql.js";
import { EventsLayer } from "../../../events/impl/layer.js";
import { VisitsLayer } from "../layer.js";

const USER_A = "00000000-0000-4000-8000-0000000000a1" as UserId;
const USER_B = "00000000-0000-4000-8000-0000000000b1" as UserId;

const GUEST_A1 = "00000000-0000-4000-8000-0000000000a2" as GuestId;
const GUEST_A2 = "00000000-0000-4000-8000-0000000000a3" as GuestId;
const GUEST_A_ARCHIVED = "00000000-0000-4000-8000-0000000000a4" as GuestId;
const GUEST_B1 = "00000000-0000-4000-8000-0000000000b2" as GuestId;
const UNKNOWN_GUEST = "00000000-0000-4000-8000-0000000000f1" as GuestId;
const MISSING_EVENT = "00000000-0000-4000-8000-0000000000f2" as EventId;

const LOCATION = "griggs-park1" as LocationId;
const LOCATION_2 = "larz-anders1" as LocationId;
const MISSING_LOCATION = "no-such-park" as LocationId;

const at = (iso: string) => DateTime.makeUnsafe(iso);
const guestIds = (ids: readonly GuestId[]) => ids;

const seed = Effect.gen(function* () {
  const database = yield* Database;

  yield* database
    .insert(usersTable)
    .values([
      { id: USER_A, email: "ada@example.com", name: "Ada" },
      { id: USER_B, email: "bo@example.com", name: "Bo" },
    ])
    .onConflictDoNothing();

  yield* database
    .insert(guestsTable)
    .values([
      {
        id: GUEST_A1,
        userId: USER_A,
        name: "William",
        photo: "https://example.com/william.png",
      },
      {
        id: GUEST_A2,
        userId: USER_A,
        name: "Winnie",
        photo: "https://example.com/winnie.png",
      },
      {
        id: GUEST_A_ARCHIVED,
        userId: USER_A,
        name: "Old Timer",
        photo: "https://example.com/old.png",
        archivedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
      {
        id: GUEST_B1,
        userId: USER_B,
        name: "Birdie",
        photo: "https://example.com/birdie.png",
      },
    ])
    .onConflictDoNothing();

  yield* database
    .insert(locationsTable)
    .values([
      {
        id: LOCATION,
        title: "Griggs Park",
        address: null,
        city: "Brookline",
        region: "MA",
        zip: "02446",
        country: "US",
        latitude: 42.3467,
        longitude: -71.1206,
        timezone: "America/New_York",
      },
      {
        id: LOCATION_2,
        title: "Larz Anderson Park",
        address: null,
        city: "Brookline",
        region: "MA",
        zip: "02445",
        country: "US",
        latitude: 42.3251,
        longitude: -71.1349,
        timezone: "America/New_York",
      },
    ])
    .onConflictDoNothing();
});

const eventAt = (locationId: LocationId, startsAt: string) =>
  Effect.gen(function* () {
    const database = yield* Database;
    return yield* database
      .select()
      .from(eventsTable)
      .where(
        and(
          eq(eventsTable.locationId, locationId),
          eq(eventsTable.startsAt, new Date(startsAt)),
        ),
      );
  });

const visitGuestIds = (visitId: string) =>
  Effect.gen(function* () {
    const database = yield* Database;
    const rows = yield* database
      .select({ id: visitGuestsTable.guestId })
      .from(visitGuestsTable)
      .where(eq(visitGuestsTable.visitId, visitId));
    return rows.map((row) => row.id).sort();
  });

const countVisits = (userId: UserId) =>
  Effect.gen(function* () {
    const database = yield* Database;
    const rows = yield* database
      .select({ id: visitsTable.id })
      .from(visitsTable)
      .where(eq(visitsTable.userId, userId));
    return rows.length;
  });

/** Inserts a Visit in the past, which the service refuses to create itself. */
const insertPastVisit = (input: {
  eventId: string;
  visitId: string;
  startsAt: string;
}) =>
  Effect.gen(function* () {
    const database = yield* Database;

    yield* database.insert(eventsTable).values({
      id: input.eventId,
      _tag: "implicit",
      locationId: LOCATION_2,
      startsAt: new Date(input.startsAt),
      details: { _tag: "implicit" },
    });
    yield* database.insert(visitsTable).values({
      id: input.visitId,
      eventId: input.eventId,
      userId: USER_A,
    });
    yield* database.insert(visitGuestsTable).values({
      visitId: input.visitId,
      guestId: GUEST_A1,
      userId: USER_A,
    });
  });

const TestLayer = VisitsLayer.pipe(
  Layer.provideMerge(EventsLayer),
  Layer.provideMerge(IdLayer.pipe(Layer.provide(SecureRandom.layerWebCrypto))),
  Layer.provideMerge(DatabaseTest()),
);

describe("Visits", () => {
  layer(TestLayer, { timeout: "60 seconds" })("VisitsLayer", (it) => {
    it.effect("schedule creates the implicit Event, Visit and guests", () =>
      Effect.gen(function* () {
        // Set the clock before the first query so the connection pool's TTL
        // timer is not woken by a later TestClock jump.
        yield* TestClock.setTime(Date.parse("2026-12-05T22:07:00.000Z"));
        yield* seed;

        const visits = yield* Visits;
        const visit = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-05T22:15:00.000Z"),
          guestIds: guestIds([GUEST_A1, GUEST_A2]),
        });

        expect(visit.userId).toBe(USER_A);
        expect(visit.guestIds).toEqual([GUEST_A1, GUEST_A2]);
        expect(yield* visitGuestIds(visit.id)).toEqual(
          [GUEST_A1, GUEST_A2].sort(),
        );

        const events = yield* eventAt(LOCATION, "2026-12-05T22:15:00.000Z");
        expect(events).toHaveLength(1);
        expect(events[0]?.id).toBe(visit.eventId);
        expect(events[0]?._tag).toBe("implicit");
      }),
    );

    it.effect("a second User scheduling the same slot reuses the Event", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-12-05T22:07:00.000Z"));
        yield* seed;

        const visits = yield* Visits;
        const first = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-05T22:30:00.000Z"),
          guestIds: guestIds([GUEST_A1]),
        });
        const second = yield* visits.schedule(USER_B, {
          locationId: LOCATION,
          startsAt: at("2026-12-05T22:30:00.000Z"),
          guestIds: guestIds([GUEST_B1]),
        });

        expect(second.eventId).toBe(first.eventId);
        expect(
          yield* eventAt(LOCATION, "2026-12-05T22:30:00.000Z"),
        ).toHaveLength(1);
      }),
    );

    it.effect("a User cannot schedule the same slot twice", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-12-05T22:07:00.000Z"));
        yield* seed;

        const visits = yield* Visits;
        const visit = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-05T22:45:00.000Z"),
          guestIds: guestIds([GUEST_A1]),
        });

        const error = yield* visits
          .schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-05T22:45:00.000Z"),
            guestIds: guestIds([GUEST_A2]),
          })
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(VisitAlreadyExists);
        if (!(error instanceof VisitAlreadyExists)) {
          return yield* Effect.die("expected VisitAlreadyExists");
        }
        expect(error.eventId).toBe(visit.eventId);
        expect(error.userId).toBe(USER_A);
      }),
    );

    it.effect(
      "the current slot is allowed at hh:07 but the previous is not",
      () =>
        Effect.gen(function* () {
          yield* TestClock.setTime(Date.parse("2026-12-05T23:07:00.000Z"));
          yield* seed;

          const visits = yield* Visits;
          const current = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-05T23:00:00.000Z"),
            guestIds: guestIds([GUEST_A1]),
          });
          expect(current.userId).toBe(USER_A);

          const error = yield* visits
            .schedule(USER_B, {
              locationId: LOCATION,
              startsAt: at("2026-12-05T22:45:00.000Z"),
              guestIds: guestIds([GUEST_B1]),
            })
            .pipe(Effect.flip);

          expect(error).toBeInstanceOf(VisitAlreadyPassed);
          if (!(error instanceof VisitAlreadyPassed)) {
            return yield* Effect.die("expected VisitAlreadyPassed");
          }
          expect(DateTime.toEpochMillis(error.startsAt)).toBe(
            Date.parse("2026-12-05T22:45:00.000Z"),
          );
        }),
    );

    it.effect("rejects foreign, archived and unknown guests", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-12-05T23:07:00.000Z"));
        yield* seed;

        const visits = yield* Visits;
        const error = yield* visits
          .schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-05T23:15:00.000Z"),
            guestIds: guestIds([
              GUEST_A1,
              GUEST_B1,
              GUEST_A_ARCHIVED,
              UNKNOWN_GUEST,
            ]),
          })
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(VisitGuestsInvalid);
        if (!(error instanceof VisitGuestsInvalid)) {
          return yield* Effect.die("expected VisitGuestsInvalid");
        }
        expect(error.guestIds).toEqual([
          GUEST_B1,
          GUEST_A_ARCHIVED,
          UNKNOWN_GUEST,
        ]);
        expect(
          yield* eventAt(LOCATION, "2026-12-05T23:15:00.000Z"),
        ).toHaveLength(0);
      }),
    );

    it.effect(
      "a missing Location fails with LocationNotFound and persists nothing",
      () =>
        Effect.gen(function* () {
          yield* TestClock.setTime(Date.parse("2026-12-05T23:07:00.000Z"));
          yield* seed;

          const visits = yield* Visits;
          const before = yield* countVisits(USER_A);

          const error = yield* visits
            .schedule(USER_A, {
              locationId: MISSING_LOCATION,
              startsAt: at("2026-12-05T23:30:00.000Z"),
              guestIds: guestIds([GUEST_A1]),
            })
            .pipe(Effect.flip);

          expect(error).toBeInstanceOf(LocationNotFound);
          if (!(error instanceof LocationNotFound)) {
            return yield* Effect.die("expected LocationNotFound");
          }
          expect(error.locationId).toBe(MISSING_LOCATION);
          expect(yield* countVisits(USER_A)).toBe(before);
        }),
    );

    it.effect("joinEvent adds a Visit, and a missing Event fails", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-12-06T00:07:00.000Z"));
        yield* seed;

        const visits = yield* Visits;
        const host = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T00:15:00.000Z"),
          guestIds: guestIds([GUEST_A1]),
        });

        const joined = yield* visits.joinEvent(USER_B, {
          eventId: host.eventId,
          guestIds: guestIds([GUEST_B1]),
        });
        expect(joined.eventId).toBe(host.eventId);
        expect(joined.userId).toBe(USER_B);
        expect(joined.guestIds).toEqual([GUEST_B1]);

        const error = yield* visits
          .joinEvent(USER_B, {
            eventId: MISSING_EVENT,
            guestIds: guestIds([GUEST_B1]),
          })
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(EventNotFound);
      }),
    );

    it.effect(
      "updateGuests replaces guests and rejects foreign guests or Visits",
      () =>
        Effect.gen(function* () {
          yield* TestClock.setTime(Date.parse("2026-12-05T23:38:00.000Z"));
          yield* seed;

          const visits = yield* Visits;
          const visit = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-05T23:45:00.000Z"),
            guestIds: guestIds([GUEST_A1]),
          });

          const updated = yield* visits.updateGuests(
            USER_A,
            visit.id,
            guestIds([GUEST_A2]),
          );
          expect(updated.guestIds).toEqual([GUEST_A2]);
          expect(yield* visitGuestIds(visit.id)).toEqual([GUEST_A2]);

          const foreignGuest = yield* visits
            .updateGuests(USER_A, visit.id, guestIds([GUEST_B1]))
            .pipe(Effect.flip);
          expect(foreignGuest).toBeInstanceOf(VisitGuestsInvalid);
          expect(yield* visitGuestIds(visit.id)).toEqual([GUEST_A2]);

          const foreignVisit = yield* visits
            .updateGuests(USER_B, visit.id, guestIds([GUEST_B1]))
            .pipe(Effect.flip);
          expect(foreignVisit).toBeInstanceOf(VisitNotFound);
        }),
    );

    it.effect("updateGuests rejects a passed Visit", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-12-06T00:01:00.000Z"));
        yield* seed;

        const visitId = "00000000-0000-4000-8000-0000000000e2";
        yield* insertPastVisit({
          eventId: "00000000-0000-4000-8000-0000000000e1",
          visitId,
          startsAt: "2026-12-05T23:45:00.000Z",
        });

        const visits = yield* Visits;
        const error = yield* visits
          .updateGuests(USER_A, visitId as VisitId, guestIds([GUEST_A2]))
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(VisitAlreadyPassed);
        expect(yield* visitGuestIds(visitId)).toEqual([GUEST_A1]);
      }),
    );

    it.effect(
      "reschedule moves the Visit and cleans up only empty Events",
      () =>
        Effect.gen(function* () {
          yield* TestClock.setTime(Date.parse("2026-12-06T00:07:00.000Z"));
          yield* seed;

          const visits = yield* Visits;
          const a = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T01:00:00.000Z"),
            guestIds: guestIds([GUEST_A1]),
          });
          const b = yield* visits.schedule(USER_B, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T01:00:00.000Z"),
            guestIds: guestIds([GUEST_B1]),
          });
          expect(b.eventId).toBe(a.eventId);

          const movedA = yield* visits.reschedule(USER_A, a.id, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T01:15:00.000Z"),
          });
          expect(movedA.eventId).not.toBe(a.eventId);
          expect(
            yield* eventAt(LOCATION, "2026-12-06T01:00:00.000Z"),
          ).toHaveLength(1);

          const movedB = yield* visits.reschedule(USER_B, b.id, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T01:30:00.000Z"),
          });
          expect(movedB.eventId).not.toBe(a.eventId);
          expect(
            yield* eventAt(LOCATION, "2026-12-06T01:00:00.000Z"),
          ).toHaveLength(0);
        }),
    );

    it.effect(
      "rescheduling onto an occupied slot fails without partial changes",
      () =>
        Effect.gen(function* () {
          yield* TestClock.setTime(Date.parse("2026-12-06T02:07:00.000Z"));
          yield* seed;

          const visits = yield* Visits;
          const early = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T02:15:00.000Z"),
            guestIds: guestIds([GUEST_A1]),
          });
          const late = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T02:30:00.000Z"),
            guestIds: guestIds([GUEST_A2]),
          });

          const error = yield* visits
            .reschedule(USER_A, early.id, {
              locationId: LOCATION,
              startsAt: at("2026-12-06T02:30:00.000Z"),
            })
            .pipe(Effect.flip);

          expect(error).toBeInstanceOf(VisitAlreadyExists);
          if (!(error instanceof VisitAlreadyExists)) {
            return yield* Effect.die("expected VisitAlreadyExists");
          }
          expect(error.eventId).toBe(late.eventId);

          const [row] = yield* (yield* Database)
            .select()
            .from(visitsTable)
            .where(eq(visitsTable.id, early.id));
          expect(row?.eventId).toBe(early.eventId);
          expect(yield* visitGuestIds(early.id)).toEqual([GUEST_A1]);
          expect(
            yield* eventAt(LOCATION, "2026-12-06T02:15:00.000Z"),
          ).toHaveLength(1);
        }),
    );

    it.effect("cancel deletes the Visit and only empty Events", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-12-06T03:07:00.000Z"));
        yield* seed;

        const visits = yield* Visits;
        const sharedA = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T03:15:00.000Z"),
          guestIds: guestIds([GUEST_A1]),
        });
        yield* visits.schedule(USER_B, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T03:15:00.000Z"),
          guestIds: guestIds([GUEST_B1]),
        });

        yield* visits.cancel(USER_A, sharedA.id);
        expect(
          yield* eventAt(LOCATION, "2026-12-06T03:15:00.000Z"),
        ).toHaveLength(1);
        expect(yield* visitGuestIds(sharedA.id)).toEqual([]);

        const empty = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T03:30:00.000Z"),
          guestIds: guestIds([GUEST_A1]),
        });
        yield* visits.cancel(USER_A, empty.id);
        expect(
          yield* eventAt(LOCATION, "2026-12-06T03:30:00.000Z"),
        ).toHaveLength(0);
      }),
    );

    it.effect("cancel rejects a passed Visit", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-12-06T04:07:00.000Z"));
        yield* seed;

        const visitId = "00000000-0000-4000-8000-0000000000e4";
        yield* insertPastVisit({
          eventId: "00000000-0000-4000-8000-0000000000e3",
          visitId,
          startsAt: "2026-12-06T03:45:00.000Z",
        });

        const visits = yield* Visits;
        const error = yield* visits
          .cancel(USER_A, visitId as VisitId)
          .pipe(Effect.flip);

        expect(error).toBeInstanceOf(VisitAlreadyPassed);
        expect((yield* visits.get(USER_A, visitId as VisitId)).id).toBe(
          visitId,
        );
      }),
    );

    it.effect("another User's Visit is reported as VisitNotFound", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-12-06T04:07:00.000Z"));
        yield* seed;

        const visits = yield* Visits;
        const visit = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T04:15:00.000Z"),
          guestIds: guestIds([GUEST_A1]),
        });

        const getError = yield* visits.get(USER_B, visit.id).pipe(Effect.flip);
        expect(getError).toBeInstanceOf(VisitNotFound);

        const cancelError = yield* visits
          .cancel(USER_B, visit.id)
          .pipe(Effect.flip);
        expect(cancelError).toBeInstanceOf(VisitNotFound);

        expect((yield* visits.get(USER_A, visit.id)).id).toBe(visit.id);
      }),
    );

    it.effect(
      "listUpcoming returns the User's Visits from the current slot, sorted",
      () =>
        Effect.gen(function* () {
          yield* TestClock.setTime(Date.parse("2026-12-06T05:07:00.000Z"));
          yield* seed;

          const visits = yield* Visits;
          const current = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T05:00:00.000Z"),
            guestIds: guestIds([GUEST_A1]),
          });
          const upcoming = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T05:15:00.000Z"),
            guestIds: guestIds([GUEST_A2]),
          });
          yield* visits.schedule(USER_B, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T05:30:00.000Z"),
            guestIds: guestIds([GUEST_B1]),
          });

          yield* insertPastVisit({
            eventId: "00000000-0000-4000-8000-0000000000e5",
            visitId: "00000000-0000-4000-8000-0000000000e6",
            startsAt: "2026-12-06T04:45:00.000Z",
          });

          const list = yield* visits.listUpcoming(USER_A);

          expect(list.map((visit) => visit.id)).toEqual([
            current.id,
            upcoming.id,
          ]);
          expect(list.map((visit) => visit.guestIds)).toEqual([
            [GUEST_A1],
            [GUEST_A2],
          ]);
        }),
    );

    it.effect("cancelFuture rolls back with the caller's transaction", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-12-06T05:07:00.000Z"));
        yield* seed;

        const database = yield* Database;
        const visits = yield* Visits;
        yield* visits.schedule(USER_B, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T06:00:00.000Z"),
          guestIds: guestIds([GUEST_B1]),
        });
        const before = yield* countVisits(USER_B);

        const error = yield* database
          .transaction(() =>
            visits
              .cancelFuture(USER_B)
              .pipe(Effect.andThen(Effect.fail("abort" as const))),
          )
          .pipe(Effect.flip);

        expect(error).toBe("abort");
        expect(yield* countVisits(USER_B)).toBe(before);
        expect(
          yield* eventAt(LOCATION, "2026-12-06T06:00:00.000Z"),
        ).toHaveLength(1);
      }),
    );
  });
});
