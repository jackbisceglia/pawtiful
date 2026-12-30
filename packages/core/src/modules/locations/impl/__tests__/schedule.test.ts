import { describe, expect, layer } from "@effect/vitest";
import { DateTime, Effect, Schema } from "effect";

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
import { Day, HalfHourUtcFromString } from "../../../../lib/schema.js";
import { EventId } from "../../../events/contract/schema.js";
import { UserId } from "../../../users/contract/schema.js";
import { LocationId } from "../../contract/schema.js";
import { Locations } from "../../contract/service.js";

const slot = Schema.decodeUnknownSync(HalfHourUtcFromString);
const day = Day.make("2026-02-01");

const onFeb1 = (time: string) => slot(`2026-02-01T${time}:00.000Z`);

describe("Locations", () => {
  layer(TestLayer, { timeout: "30 seconds" })("getWithSchedule", (it) => {
    it.effect("lists Events on a local day with public Users and Guests", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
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
          { id: testId(0xe100), locationId, startsAt: onFeb1("04:30") },
          { id: firstId, locationId, startsAt: onFeb1("05:00") },
          {
            id: secondId,
            locationId,
            startsAt: slot("2026-02-02T04:30:00.000Z"),
          },
          {
            id: testId(0xe103),
            locationId,
            startsAt: slot("2026-02-02T05:00:00.000Z"),
          },
        ]);
        yield* insertVisit({
          id: visitId,
          eventId: firstId,
          userId,
          guestIds: [rex, milo],
        });

        const { schedule } = yield* locations.getWithSchedule(locationId, day);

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

    it.effect(
      "defaults to the Location’s 23-hour day while UTC is already tomorrow",
      () =>
        Effect.gen(function* () {
          yield* setTime("2026-03-09T02:00:00Z");
          const locations = yield* Locations;
          const locationId = LocationId.make("spring-park1");
          yield* insertLocation(locationId);
          yield* insertEvents([
            {
              id: testId(0xe110),
              locationId,
              startsAt: slot("2026-03-08T04:30:00Z"),
            },
            {
              id: testId(0xe111),
              locationId,
              startsAt: slot("2026-03-08T05:00:00Z"),
            },
            {
              id: testId(0xe112),
              locationId,
              startsAt: slot("2026-03-09T03:30:00Z"),
            },
            {
              id: testId(0xe113),
              locationId,
              startsAt: slot("2026-03-09T04:00:00Z"),
            },
          ]);

          const { schedule } = yield* locations.getWithSchedule(locationId);
          expect(schedule.map((event) => event.id)).toEqual([
            testId(0xe111),
            testId(0xe112),
          ]);
        }),
    );

    it.effect("includes the last half hour of a 25-hour day", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const locationId = LocationId.make("autumn-park1");
        yield* insertLocation(locationId);
        yield* insertEvents([
          {
            id: testId(0xe120),
            locationId,
            startsAt: slot("2026-11-01T04:00:00Z"),
          },
          {
            id: testId(0xe121),
            locationId,
            startsAt: slot("2026-11-02T04:30:00Z"),
          },
          {
            id: testId(0xe122),
            locationId,
            startsAt: slot("2026-11-02T05:00:00Z"),
          },
        ]);

        const { schedule } = yield* locations.getWithSchedule(
          locationId,
          Day.make("2026-11-01"),
        );
        expect(schedule.map((event) => event.id)).toEqual([
          testId(0xe120),
          testId(0xe121),
        ]);
      }),
    );

    it.effect("reads the schedule in one statement", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const locationId = LocationId.make("one-stmt-prk");
        yield* insertLocation(locationId);

        const { result, operations } = yield* withDatabaseOperations(
          locations.getWithSchedule(locationId, day),
        );

        expect(result).toMatchObject({
          id: locationId,
          title: `Park ${locationId}`,
          schedule: [],
        });
        expect(operations).toHaveLength(1);
      }),
    );

    it.effect("fails getWithSchedule with LocationNotFound", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const locationId = LocationId.make("missing-lst0");

        const error = yield* locations
          .getWithSchedule(locationId, day)
          .pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "LocationNotFound", locationId });
      }),
    );
  });
});
