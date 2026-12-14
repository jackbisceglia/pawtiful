import { describe, expect, layer } from "@effect/vitest";
import { DateTime, Effect, Schema } from "effect";

import {
  insertEvents,
  insertGuests,
  insertLocation,
  insertUsers,
  insertVisit,
  testId,
  TestLayer,
  withDatabaseOperations,
} from "../../../../__tests__/fixtures.js";
import { QuarterHourUtcFromString } from "../../../../lib/schema.js";
import { EventId, EventTimeRange } from "../../../events/contract/schema.js";
import { UserId } from "../../../users/contract/schema.js";
import { LocationId } from "../../contract/schema.js";
import { Locations } from "../../contract/service.js";

const slot = Schema.decodeUnknownSync(QuarterHourUtcFromString);
const range = Schema.decodeSync(EventTimeRange)({
  from: "2026-02-01T10:00:00.000Z",
  to: "2026-02-01T11:00:00.000Z",
});

const onFeb1 = (time: string) => slot(`2026-02-01T${time}:00.000Z`);

describe("Locations", () => {
  layer(TestLayer, { timeout: "30 seconds" })("getWithSchedule", (it) => {
    it.effect("lists Events in [from, to) with public Users and Guests", () =>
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

        const { schedule } = yield* locations.getWithSchedule(
          locationId,
          range,
        );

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
        const locations = yield* Locations;
        const locationId = LocationId.make("one-stmt-prk");
        yield* insertLocation(locationId);

        const { result, operations } = yield* withDatabaseOperations(
          locations.getWithSchedule(locationId, range),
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
          .getWithSchedule(locationId, range)
          .pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "LocationNotFound", locationId });
      }),
    );
  });
});
