import { describe, expect, layer } from "@effect/vitest";
import { Effect, Option, Schema } from "effect";

import { HalfHourUtcFromString } from "../lib/schema.js";
import { EventTimeRange } from "../modules/events/contract/schema.js";
import { Events } from "../modules/events/contract/service.js";
import { CreateGuestInput } from "../modules/guests/contract/schema.js";
import { Guests } from "../modules/guests/contract/service.js";
import { LocationId } from "../modules/locations/contract/schema.js";
import { Locations } from "../modules/locations/contract/service.js";
import { UserId } from "../modules/users/contract/schema.js";
import { Users } from "../modules/users/contract/service.js";
import { Visits } from "../modules/visits/contract/service.js";
import {
  insertLocation,
  insertUsers,
  setTime,
  testId,
  TestLayer,
} from "./fixtures.js";

const decodeGuest = Schema.decodeEffect(CreateGuestInput);
const decodeSlot = Schema.decodeSync(HalfHourUtcFromString);
const fivePm = decodeSlot("2026-12-05T22:00:00.000Z");
const range = Schema.decodeSync(EventTimeRange)({
  from: "2026-12-05T05:00:00.000Z",
  to: "2026-12-06T05:00:00.000Z",
});
const photo = "https://example.com/dog.png";

describe("schedule", () => {
  layer(TestLayer, { timeout: "30 seconds" })("MVP stories", (it) => {
    it.effect("schedules Visits, archives a Guest and deletes a User", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-05T15:00:00.000Z");
        const users = yield* Users;
        const guests = yield* Guests;
        const visits = yield* Visits;
        const events = yield* Events;

        const locationId = LocationId.make("test-park-01");
        yield* insertLocation(locationId);

        const locations = yield* Locations;
        const you = { id: UserId.make(testId(1)), name: "You" };
        const neighbor = { id: UserId.make(testId(2)), name: "Neighbor" };
        yield* insertUsers([you, neighbor]);
        const william = yield* guests.create(
          you.id,
          yield* decodeGuest({
            name: "William",
            photo,
          }),
        );
        const birdie = yield* guests.create(
          neighbor.id,
          yield* decodeGuest({
            name: "Birdie",
            photo,
          }),
        );

        const slot = { locationId, startsAt: fivePm };
        const yourVisit = yield* visits.schedule(you.id, {
          ...slot,
          guestIds: [william.id],
        });
        const neighborVisit = yield* visits.schedule(neighbor.id, {
          ...slot,
          guestIds: [birdie.id],
        });
        expect(neighborVisit.eventId).toBe(yourVisit.eventId);

        yield* locations.upsert({
          ...(yield* locations.get(locationId, Option.none())),
          address: "1 Park Road",
        });

        const { schedule } = yield* locations.getWithSchedule(
          locationId,
          range,
        );
        expect(schedule).toMatchObject([
          {
            id: yourVisit.eventId,
            visits: [
              { visitId: yourVisit.id, guests: [{ name: "William" }] },
              { visitId: neighborVisit.id, guests: [{ name: "Birdie" }] },
            ],
          },
        ]);
        expect(schedule[0]?.visits[0]?.user).toEqual({
          id: you.id,
          displayName: you.name,
          photo: null,
        });

        yield* guests.archive(neighbor.id, birdie.id);
        const afterGuestArchive = yield* locations.getWithSchedule(
          locationId,
          range,
        );
        expect(afterGuestArchive.schedule).toMatchObject([
          { visits: [{ visitId: yourVisit.id }] },
        ]);

        yield* users.remove(you.id);
        expect(
          (yield* locations.getWithSchedule(locationId, range)).schedule,
        ).toEqual([]);
        expect(
          yield* events.get(yourVisit.eventId).pipe(Effect.flip),
        ).toMatchObject({ _tag: "EventNotFound" });
      }),
    );
  });
});
