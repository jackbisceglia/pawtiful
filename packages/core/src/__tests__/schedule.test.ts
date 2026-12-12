import { describe, expect, layer } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { TestClock } from "effect/testing";

import { QuarterHourUtcFromString } from "../lib/schema.js";
import { EventTimeRange } from "../modules/events/contract/schema.js";
import { Events } from "../modules/events/contract/service.js";
import { CreateGuestInput } from "../modules/guests/contract/schema.js";
import { Guests } from "../modules/guests/contract/service.js";
import { GRIGGS_PARK, seedLocations } from "../modules/locations/impl/seed.js";
import { CreateUserInput } from "../modules/users/contract/schema.js";
import { Users } from "../modules/users/contract/service.js";
import { Visits } from "../modules/visits/contract/service.js";
import { TestLayer } from "./fixtures.js";

/*
 * The MVP stories end to end on the real layers and the checked-in migration:
 * schedule a Visit to Griggs Park, and check who else is going.
 */

const decodeSlot = Schema.decodeUnknownSync(QuarterHourUtcFromString);
const fivePm = decodeSlot("2026-12-05T22:00:00.000Z"); // 5:00 PM in Brookline
const range = Schema.decodeSync(EventTimeRange)({
  from: "2026-12-05T05:00:00.000Z",
  to: "2026-12-06T05:00:00.000Z",
});
const photo = "https://example.com/dog.png";

describe("schedule", () => {
  layer(TestLayer, { timeout: "30 seconds" })("MVP stories", (it) => {
    it.effect("schedules, shows attendees, and prunes on archive", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-12-05T15:00:00.000Z"));
        const users = yield* Users;
        const guests = yield* Guests;
        const visits = yield* Visits;
        const events = yield* Events;

        yield* seedLocations;

        const you = yield* users.create(
          yield* Schema.decodeEffect(CreateUserInput)({
            email: " You@Example.com ",
            displayName: "You",
          }),
        );
        const neighbor = yield* users.create(
          yield* Schema.decodeEffect(CreateUserInput)({
            email: "neighbor@example.com",
            displayName: "Neighbor",
          }),
        );
        const william = yield* guests.create(
          you.id,
          yield* Schema.decodeEffect(CreateGuestInput)({
            name: "William",
            photo,
          }),
        );
        const birdie = yield* guests.create(
          neighbor.id,
          yield* Schema.decodeEffect(CreateGuestInput)({
            name: "Birdie",
            photo,
          }),
        );

        const yourVisit = yield* visits.schedule(you.id, {
          locationId: GRIGGS_PARK.id,
          startsAt: fivePm,
          guestIds: [william.id],
        });
        const neighborVisit = yield* visits.schedule(neighbor.id, {
          locationId: GRIGGS_PARK.id,
          startsAt: fivePm,
          guestIds: [birdie.id],
        });
        expect(neighborVisit.eventId).toBe(yourVisit.eventId);

        // Anyone can see that Birdie is going at 5:00 PM.
        const schedule = yield* events.listByLocation(GRIGGS_PARK.id, range);
        expect(schedule).toHaveLength(1);
        expect(
          schedule[0]?.visits.flatMap((visit) =>
            visit.guests.map((guest) => guest.name),
          ),
        ).toEqual(["William", "Birdie"]);
        expect(Object.keys(schedule[0]?.visits[0]?.user ?? {}).sort()).toEqual([
          "displayName",
          "id",
          "photo",
        ]);

        // Archiving Birdie cancels the neighbor's now-empty Visit only.
        yield* guests.archive(neighbor.id, birdie.id);
        const afterGuestArchive = yield* events.listByLocation(
          GRIGGS_PARK.id,
          range,
        );
        expect(afterGuestArchive[0]?.visits.map((v) => v.visitId)).toEqual([
          yourVisit.id,
        ]);

        // Archiving you removes the last Visit and its implicit Event.
        yield* users.archive(you.id);
        expect(yield* events.listByLocation(GRIGGS_PARK.id, range)).toEqual([]);
        expect(
          yield* events.get(yourVisit.eventId).pipe(Effect.flip),
        ).toMatchObject({ _tag: "EventNotFound" });
      }),
    );
  });
});
