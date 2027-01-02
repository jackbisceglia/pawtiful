import { describe, expect, layer } from "@effect/vitest";
import { eq } from "drizzle-orm";
import { Array, DateTime, Effect, Layer, Schema } from "effect";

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
import { HalfHourUtcFromString } from "../../../../lib/schema.js";
import { EventId } from "../../../events/contract/schema.js";
import { GuestId } from "../../../guests/contract/schema.js";
import { Guests } from "../../../guests/contract/service.js";
import { LocationId } from "../../../locations/contract/schema.js";
import { UserId } from "../../../users/contract/schema.js";
import { VisitId } from "../../contract/schema.js";
import { Visits } from "../../contract/service.js";
import { visitsTable } from "../../contract/sql.js";

const USER_A = UserId.make(testId(0xa1));
const USER_B = UserId.make(testId(0xb1));

const GUEST_A1 = GuestId.make(testId(0xa2));
const GUEST_A2 = GuestId.make(testId(0xa3));
const GUEST_A_ARCHIVED = GuestId.make(testId(0xa4));
const GUEST_B1 = GuestId.make(testId(0xb2));
const UNKNOWN_GUEST = GuestId.make(testId(0xf1));
const MISSING_EVENT = EventId.make(testId(0xf2));

const LOCATION = LocationId.make("griggs-park1");
const LOCATION_2 = LocationId.make("larz-anders1");
const MISSING_LOCATION = LocationId.make("no-such-park");

const at = Schema.decodeUnknownSync(HalfHourUtcFromString);

const VisitsTestLayer = Layer.effectDiscard(
  Effect.gen(function* () {
    yield* setTime("2026-12-05T22:14:00.000Z");
    yield* insertUsers([{ id: USER_A }, { id: USER_B }]);
    yield* insertGuests([
      { id: GUEST_A1, userId: USER_A },
      { id: GUEST_A2, userId: USER_A },
      {
        id: GUEST_A_ARCHIVED,
        userId: USER_A,
        archivedAt: DateTime.makeUnsafe("2026-01-01T00:00:00.000Z"),
      },
      { id: GUEST_B1, userId: USER_B },
    ]);
    yield* insertLocation(LOCATION);
    yield* insertLocation(LOCATION_2);
  }),
).pipe(Layer.provideMerge(TestLayer));

const eventAt = Effect.fnUntraced(function* (
  locationId: LocationId,
  startsAt: string,
) {
  const database = yield* Database;
  return yield* database.query.eventsTable.findMany({
    where: { locationId, startsAt: { eq: DateTime.toDateUtc(at(startsAt)) } },
    columns: { id: true, _tag: true },
  });
});

const visitGuestIds = Effect.fnUntraced(function* (visitId: VisitId) {
  const database = yield* Database;
  const rows = yield* database.query.visitGuestsTable.findMany({
    where: { visitId },
    columns: { guestId: true },
    orderBy: { guestId: "asc" },
  });

  return rows.map((row) => row.guestId);
});

const countVisits = Effect.fnUntraced(function* (userId: UserId) {
  const database = yield* Database;
  return yield* database.$count(visitsTable, eq(visitsTable.userId, userId));
});

const insertPastVisit = Effect.fnUntraced(function* ({
  eventId,
  visitId,
  startsAt,
}: {
  readonly eventId: string;
  readonly visitId: VisitId;
  readonly startsAt: string;
}) {
  yield* insertEvents([
    { id: eventId, locationId: LOCATION_2, startsAt: at(startsAt) },
  ]);
  yield* insertVisit({
    id: visitId,
    eventId,
    userId: USER_A,
    guestIds: [GUEST_A1],
  });
});

describe("Visits", () => {
  layer(VisitsTestLayer, { timeout: "60 seconds" })("VisitsLayer", (it) => {
    it.effect("schedule creates the implicit Event, Visit and Guests", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-05T22:14:00.000Z");

        const visits = yield* Visits;
        const { result: visit, operations } = yield* withDatabaseOperations(
          visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-05T22:30:00.000Z"),
            guestIds: [GUEST_A1, GUEST_A2],
          }),
        );
        expect(operations).toHaveLength(6);

        expect(visit.userId).toBe(USER_A);
        expect(visit.guestIds).toEqual([GUEST_A1, GUEST_A2]);
        expect(yield* visitGuestIds(visit.id)).toEqual([GUEST_A1, GUEST_A2]);

        const events = yield* eventAt(LOCATION, "2026-12-05T22:30:00.000Z");
        expect(events).toEqual([{ id: visit.eventId, _tag: "implicit" }]);
      }),
    );

    it.effect("a second User scheduling the same slot reuses the Event", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-05T22:14:00.000Z");

        const visits = yield* Visits;
        const first = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-05T23:00:00.000Z"),
          guestIds: [GUEST_A1],
        });
        const { result: second, operations } = yield* withDatabaseOperations(
          visits.schedule(USER_B, {
            locationId: LOCATION,
            startsAt: at("2026-12-05T23:00:00.000Z"),
            guestIds: [GUEST_B1],
          }),
        );
        expect(operations).toHaveLength(7);

        expect(second.eventId).toBe(first.eventId);
        expect(
          yield* eventAt(LOCATION, "2026-12-05T23:00:00.000Z"),
        ).toHaveLength(1);
      }),
    );

    it.effect("a User cannot schedule the same slot twice", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-05T22:14:00.000Z");

        const visits = yield* Visits;
        const visit = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-05T23:30:00.000Z"),
          guestIds: [GUEST_A1],
        });

        const error = yield* visits
          .schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-05T23:30:00.000Z"),
            guestIds: [GUEST_A2],
          })
          .pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "VisitAlreadyExists",
          eventId: visit.eventId,
          userId: USER_A,
        });
      }),
    );

    it.effect(
      "the current slot is allowed at hh:07 but the previous is not",
      () =>
        Effect.gen(function* () {
          yield* setTime("2026-12-06T00:14:00.000Z");

          const visits = yield* Visits;
          const current = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T00:00:00.000Z"),
            guestIds: [GUEST_A1],
          });
          expect(current.userId).toBe(USER_A);

          const error = yield* visits
            .schedule(USER_B, {
              locationId: LOCATION,
              startsAt: at("2026-12-05T23:30:00.000Z"),
              guestIds: [GUEST_B1],
            })
            .pipe(Effect.flip);

          expect(error).toMatchObject({
            _tag: "VisitAlreadyPassed",
            startsAt: at("2026-12-05T23:30:00.000Z"),
          });
        }),
    );

    it.effect("rejects foreign, archived and unknown Guests", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-06T00:14:00.000Z");

        const visits = yield* Visits;
        const error = yield* visits
          .schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T00:30:00.000Z"),
            guestIds: [GUEST_A1, GUEST_B1, GUEST_A_ARCHIVED, UNKNOWN_GUEST],
          })
          .pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "VisitGuestsInvalid",
          guestIds: [GUEST_B1, GUEST_A_ARCHIVED, UNKNOWN_GUEST],
        });
        expect(
          yield* eventAt(LOCATION, "2026-12-06T00:30:00.000Z"),
        ).toHaveLength(0);
      }),
    );

    it.effect(
      "a missing Location fails with LocationNotFound and persists nothing",
      () =>
        Effect.gen(function* () {
          yield* setTime("2026-12-06T00:14:00.000Z");

          const visits = yield* Visits;
          const before = yield* countVisits(USER_A);

          const error = yield* visits
            .schedule(USER_A, {
              locationId: MISSING_LOCATION,
              startsAt: at("2026-12-06T01:00:00.000Z"),
              guestIds: [GUEST_A1],
            })
            .pipe(Effect.flip);

          expect(error).toMatchObject({
            _tag: "LocationNotFound",
            locationId: MISSING_LOCATION,
          });
          expect(yield* countVisits(USER_A)).toBe(before);
        }),
    );

    it.effect("joinEvent adds a Visit, and a missing Event fails", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-06T02:14:00.000Z");

        const visits = yield* Visits;
        const host = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T02:30:00.000Z"),
          guestIds: [GUEST_A1],
        });

        const { result: joined, operations } = yield* withDatabaseOperations(
          visits.joinEvent(USER_B, {
            eventId: host.eventId,
            guestIds: [GUEST_B1],
          }),
        );
        expect(operations).toHaveLength(6);
        expect(joined.eventId).toBe(host.eventId);
        expect(joined.userId).toBe(USER_B);
        expect(joined.guestIds).toEqual([GUEST_B1]);

        const error = yield* visits
          .joinEvent(USER_B, {
            eventId: MISSING_EVENT,
            guestIds: [GUEST_B1],
          })
          .pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "EventNotFound",
          eventId: MISSING_EVENT,
        });
      }),
    );

    it.effect(
      "updateGuests replaces Guests and rejects foreign Guests or Visits",
      () =>
        Effect.gen(function* () {
          yield* setTime("2026-12-06T01:16:00.000Z");

          const visits = yield* Visits;
          const visit = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T01:30:00.000Z"),
            guestIds: [GUEST_A1, GUEST_A2],
          });

          const { result: updated, operations } = yield* withDatabaseOperations(
            visits.updateGuests(USER_A, visit.id, [GUEST_A2]),
          );
          expect(operations).toHaveLength(7);
          expect(operations).toContainEqual(
            expect.stringMatching(
              /insert into "visit_guests".*update "visits"/i,
            ),
          );
          expect(updated.guestIds).toEqual([GUEST_A2]);
          expect(yield* visitGuestIds(visit.id)).toEqual([GUEST_A2]);

          const foreignGuest = yield* visits
            .updateGuests(USER_A, visit.id, [GUEST_B1])
            .pipe(Effect.flip);
          expect(foreignGuest).toMatchObject({
            _tag: "VisitGuestsInvalid",
            guestIds: [GUEST_B1],
          });
          expect(yield* visitGuestIds(visit.id)).toEqual([GUEST_A2]);

          const foreignVisit = yield* visits
            .updateGuests(USER_B, visit.id, [GUEST_A1])
            .pipe(Effect.flip);
          expect(foreignVisit).toMatchObject({
            _tag: "VisitNotFound",
            visitId: visit.id,
          });
        }),
    );

    it.effect(
      "updateGuests restores the old links when replacement fails",
      () =>
        Effect.gen(function* () {
          yield* setTime("2026-12-06T01:16:00.000Z");
          const visits = yield* Visits;
          const visit = yield* visits.schedule(USER_A, {
            locationId: LOCATION_2,
            startsAt: at("2026-12-06T01:00:00.000Z"),
            guestIds: [GUEST_A1],
          });

          const error = yield* visits
            .updateGuests(USER_A, visit.id, [GUEST_A2, GUEST_A2])
            .pipe(Effect.flip);
          expect(error._tag).toBe("EffectDrizzleQueryError");
          expect(yield* visitGuestIds(visit.id)).toEqual([GUEST_A1]);
        }),
    );

    it.effect("updateGuests rejects a passed Visit", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-06T02:02:00.000Z");

        const visitId = VisitId.make(testId(0xe2));
        yield* insertPastVisit({
          eventId: testId(0xe1),
          visitId,
          startsAt: "2026-12-06T01:30:00.000Z",
        });

        const visits = yield* Visits;
        const error = yield* visits
          .updateGuests(USER_A, visitId, [UNKNOWN_GUEST])
          .pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "VisitAlreadyPassed",
          startsAt: at("2026-12-06T01:30:00.000Z"),
        });
        expect(yield* visitGuestIds(visitId)).toEqual([GUEST_A1]);
      }),
    );

    it.effect(
      "reschedule moves the Visit and cleans up only empty Events",
      () =>
        Effect.gen(function* () {
          yield* setTime("2026-12-06T02:14:00.000Z");

          const visits = yield* Visits;
          const a = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T04:00:00.000Z"),
            guestIds: [GUEST_A1],
          });
          const b = yield* visits.schedule(USER_B, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T04:00:00.000Z"),
            guestIds: [GUEST_B1],
          });
          expect(b.eventId).toBe(a.eventId);

          const movedA = yield* visits.reschedule(USER_A, a.id, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T04:30:00.000Z"),
          });
          expect(movedA.eventId).not.toBe(a.eventId);
          expect(movedA).toEqual(yield* visits.get(USER_A, a.id));
          expect(
            yield* eventAt(LOCATION, "2026-12-06T04:00:00.000Z"),
          ).toHaveLength(1);

          const movedB = yield* visits.reschedule(USER_B, b.id, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T05:00:00.000Z"),
          });
          expect(movedB.eventId).not.toBe(a.eventId);
          expect(
            yield* eventAt(LOCATION, "2026-12-06T04:00:00.000Z"),
          ).toHaveLength(0);
        }),
    );

    it.effect(
      "rescheduling onto an occupied slot fails without partial changes",
      () =>
        Effect.gen(function* () {
          yield* setTime("2026-12-06T06:14:00.000Z");

          const visits = yield* Visits;
          const early = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T06:30:00.000Z"),
            guestIds: [GUEST_A1],
          });
          const late = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T07:00:00.000Z"),
            guestIds: [GUEST_A2],
          });

          const error = yield* visits
            .reschedule(USER_A, early.id, {
              locationId: LOCATION,
              startsAt: at("2026-12-06T07:00:00.000Z"),
            })
            .pipe(Effect.flip);

          expect(error).toMatchObject({
            _tag: "VisitAlreadyExists",
            eventId: late.eventId,
          });

          const unchanged = yield* visits.get(USER_A, early.id);
          expect(unchanged.eventId).toBe(early.eventId);
          expect(yield* visitGuestIds(early.id)).toEqual([GUEST_A1]);
          expect(
            yield* eventAt(LOCATION, "2026-12-06T06:30:00.000Z"),
          ).toHaveLength(1);
        }),
    );

    it.effect("cancel deletes the Visit and only empty Events", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-06T08:14:00.000Z");

        const visits = yield* Visits;
        const sharedA = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T08:30:00.000Z"),
          guestIds: [GUEST_A1],
        });
        yield* visits.schedule(USER_B, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T08:30:00.000Z"),
          guestIds: [GUEST_B1],
        });

        yield* visits.cancel(USER_A, sharedA.id);
        expect(
          yield* eventAt(LOCATION, "2026-12-06T08:30:00.000Z"),
        ).toHaveLength(1);
        expect(yield* visitGuestIds(sharedA.id)).toEqual([]);

        const empty = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T09:00:00.000Z"),
          guestIds: [GUEST_A1],
        });
        yield* visits.cancel(USER_A, empty.id);
        expect(
          yield* eventAt(LOCATION, "2026-12-06T09:00:00.000Z"),
        ).toHaveLength(0);
      }),
    );

    it.effect("cancel rejects a passed Visit", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-06T10:14:00.000Z");

        const visitId = VisitId.make(testId(0xe4));
        yield* insertPastVisit({
          eventId: testId(0xe3),
          visitId,
          startsAt: "2026-12-06T09:30:00.000Z",
        });

        const visits = yield* Visits;
        const error = yield* visits.cancel(USER_A, visitId).pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "VisitAlreadyPassed",
          startsAt: at("2026-12-06T09:30:00.000Z"),
        });
        expect((yield* visits.get(USER_A, visitId)).id).toBe(visitId);
      }),
    );

    it.effect("another User's Visit is reported as VisitNotFound", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-06T10:14:00.000Z");

        const visits = yield* Visits;
        const visit = yield* visits.schedule(USER_A, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T10:30:00.000Z"),
          guestIds: [GUEST_A1],
        });

        const getError = yield* visits.get(USER_B, visit.id).pipe(Effect.flip);
        expect(getError).toMatchObject({
          _tag: "VisitNotFound",
          visitId: visit.id,
        });

        const cancelError = yield* visits
          .cancel(USER_B, visit.id)
          .pipe(Effect.flip);
        expect(cancelError).toMatchObject({
          _tag: "VisitNotFound",
          visitId: visit.id,
        });

        expect((yield* visits.get(USER_A, visit.id)).id).toBe(visit.id);
      }),
    );

    it.effect(
      "listUpcoming returns the User's Visits from the current slot, sorted",
      () =>
        Effect.gen(function* () {
          yield* setTime("2026-12-06T12:14:00.000Z");

          const visits = yield* Visits;
          const current = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T12:00:00.000Z"),
            guestIds: [GUEST_A1],
          });
          const upcoming = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T12:30:00.000Z"),
            guestIds: [GUEST_A1, GUEST_A2],
          });
          yield* visits.schedule(USER_B, {
            locationId: LOCATION,
            startsAt: at("2026-12-06T12:30:00.000Z"),
            guestIds: [GUEST_B1],
          });

          yield* insertPastVisit({
            eventId: testId(0xe5),
            visitId: VisitId.make(testId(0xe6)),
            startsAt: "2026-12-06T11:30:00.000Z",
          });

          const { result: list, operations } = yield* withDatabaseOperations(
            visits.listUpcoming(USER_A),
          );
          expect(operations).toHaveLength(1);
          expect(list[0]?.event).toMatchObject({
            id: current.eventId,
            startsAt: at("2026-12-06T12:00:00.000Z"),
            location: { id: LOCATION, title: `Park ${LOCATION}` },
          });

          expect(Array.map(list, (visit) => visit.id)).toEqual([
            current.id,
            upcoming.id,
          ]);
          expect(Array.map(list, (visit) => visit.guestIds)).toEqual([
            [GUEST_A1],
            [GUEST_A1, GUEST_A2],
          ]);
        }),
    );

    it.effect("cancelFuture rolls back with the caller's transaction", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-06T12:14:00.000Z");

        const database = yield* Database;
        const visits = yield* Visits;
        yield* visits.schedule(USER_B, {
          locationId: LOCATION,
          startsAt: at("2026-12-06T14:00:00.000Z"),
          guestIds: [GUEST_B1],
        });
        const before = yield* countVisits(USER_B);

        const error = yield* database
          .transaction(() =>
            visits
              .cancelFuture(USER_B)
              .pipe(Effect.andThen(Effect.fail("abort"))),
          )
          .pipe(Effect.flip);

        expect(error).toBe("abort");
        expect(yield* countVisits(USER_B)).toBe(before);
        expect(
          yield* eventAt(LOCATION, "2026-12-06T14:00:00.000Z"),
        ).toHaveLength(1);
      }),
    );
  });
});

describe("Visit and Guest consistency", { timeout: 60_000 }, () => {
  layer(VisitsTestLayer, { buildPerTest: true })((it) => {
    it.effect(
      "an archived Guest stays in the current slot but cannot move to tomorrow",
      () =>
        Effect.gen(function* () {
          const visits = yield* Visits;
          const guests = yield* Guests;
          yield* setTime("2026-12-05T17:07:00.000Z");
          const visit = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-05T17:00:00.000Z"),
            guestIds: [GUEST_A1],
          });
          yield* guests.archive(USER_A, GUEST_A1);
          const past = at("2026-12-05T16:30:00.000Z");
          const passed = yield* visits
            .reschedule(USER_A, visit.id, {
              locationId: LOCATION,
              startsAt: past,
            })
            .pipe(Effect.flip);
          expect(passed).toMatchObject({
            _tag: "VisitAlreadyPassed",
            startsAt: past,
          });

          const tomorrow = "2026-12-06T17:00:00.000Z";
          const error = yield* visits
            .reschedule(USER_A, visit.id, {
              locationId: LOCATION_2,
              startsAt: at(tomorrow),
            })
            .pipe(Effect.flip);
          expect(error).toMatchObject({
            _tag: "VisitGuestsInvalid",
            guestIds: [GUEST_A1],
          });
          expect(yield* visits.get(USER_A, visit.id)).toEqual(visit);
          expect(yield* eventAt(LOCATION_2, tomorrow)).toEqual([]);
        }),
    );

    it.effect(
      "archive preserves past and current attendance at the boundary and keeps a shared Event",
      () =>
        Effect.gen(function* () {
          const visits = yield* Visits;
          const guests = yield* Guests;
          yield* setTime("2026-12-05T17:00:00.000Z");
          const schedule = (time: string) =>
            visits.schedule(USER_A, {
              locationId: LOCATION,
              startsAt: at(time),
              guestIds: [GUEST_A1],
            });
          const past = yield* schedule("2026-12-05T17:00:00.000Z");
          const current = yield* schedule("2026-12-05T17:30:00.000Z");
          const future = yield* schedule("2026-12-05T18:00:00.000Z");
          const shared = yield* visits.joinEvent(USER_B, {
            eventId: future.eventId,
            guestIds: [GUEST_B1],
          });
          yield* setTime("2026-12-05T17:30:00.000Z");
          yield* guests.archive(USER_A, GUEST_A1);
          expect(yield* visits.get(USER_A, past.id)).toEqual(past);
          expect(yield* visits.get(USER_A, current.id)).toEqual(current);
          expect(
            yield* visits.get(USER_A, future.id).pipe(Effect.flip),
          ).toMatchObject({ _tag: "VisitNotFound" });
          expect(yield* visits.get(USER_B, shared.id)).toEqual(shared);
        }),
    );

    it.effect(
      "a malformed stored Event ID fails decoding and rolls back Guest and Visit changes",
      () =>
        Effect.gen(function* () {
          const visits = yield* Visits;
          const guests = yield* Guests;
          const eventId = "invalid";
          const visitId = VisitId.make(testId(0xee));
          yield* setTime("2026-12-05T17:07:00.000Z");
          yield* insertEvents([
            {
              id: eventId,
              locationId: LOCATION,
              startsAt: at("2026-12-05T17:30:00.000Z"),
            },
          ]);
          yield* insertVisit({
            id: visitId,
            eventId,
            userId: USER_A,
            guestIds: [GUEST_A1],
          });
          expect(
            (yield* visits.cancel(USER_A, visitId).pipe(Effect.flip))._tag,
          ).toBe("SchemaError");
          expect(
            (yield* visits.cancelFuture(USER_A).pipe(Effect.flip))._tag,
          ).toBe("SchemaError");
          expect(
            (yield* guests.archive(USER_A, GUEST_A1).pipe(Effect.flip))._tag,
          ).toBe("SchemaError");
          expect(yield* visitGuestIds(visitId)).toEqual([GUEST_A1]);
          expect(yield* guests.listActive(USER_A)).toContainEqual(
            expect.objectContaining({ id: GUEST_A1 }),
          );
        }),
    );

    it.effect(
      "rolling back a move restores the source and removes the new Event",
      () =>
        Effect.gen(function* () {
          const visits = yield* Visits;
          const database = yield* Database;
          yield* setTime("2026-12-05T17:07:00.000Z");
          const visit = yield* visits.schedule(USER_A, {
            locationId: LOCATION,
            startsAt: at("2026-12-05T17:30:00.000Z"),
            guestIds: [GUEST_A1],
          });
          const target = "2026-12-05T18:00:00.000Z";
          const error = yield* database
            .transaction(() =>
              visits
                .reschedule(USER_A, visit.id, {
                  locationId: LOCATION,
                  startsAt: at(target),
                })
                .pipe(Effect.andThen(Effect.fail("abort"))),
            )
            .pipe(Effect.flip);
          expect(error).toBe("abort");
          expect(yield* visits.get(USER_A, visit.id)).toEqual(visit);
          expect(yield* eventAt(LOCATION, target)).toEqual([]);
        }),
    );
  });
});
