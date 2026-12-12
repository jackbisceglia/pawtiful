import { describe, expect, layer } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { QuarterHourUtcFromString } from "../lib/schema.js";
import { EventTimeRange } from "../modules/events/contract/schema.js";
import { Events } from "../modules/events/contract/service.js";
import { CreateGuestInput } from "../modules/guests/contract/schema.js";
import { Guests } from "../modules/guests/contract/service.js";
import { GRIGGS_PARK, seedLocations } from "../modules/locations/impl/seed.js";
import { CreateUserInput } from "../modules/users/contract/schema.js";
import { Users } from "../modules/users/contract/service.js";
import { Visits } from "../modules/visits/contract/service.js";
import { setTime, TestLayer } from "./fixtures.js";

const decodeUser = Schema.decodeEffect(CreateUserInput);
const decodeGuest = Schema.decodeEffect(CreateGuestInput);
const decodeSlot = Schema.decodeSync(QuarterHourUtcFromString);
const fivePm = decodeSlot("2026-12-05T22:00:00.000Z"); // 5:00 PM in Brookline
const range = Schema.decodeSync(EventTimeRange)({
  from: "2026-12-05T05:00:00.000Z",
  to: "2026-12-06T05:00:00.000Z",
});
const photo = "https://example.com/dog.png";

describe("schedule", () => {
  layer(TestLayer, { timeout: "30 seconds" })("MVP stories", (it) => {
    it.effect("schedules, shows Guests, and prunes on archive", () =>
      Effect.gen(function* () {
        yield* setTime("2026-12-05T15:00:00.000Z");
        const users = yield* Users;
        const guests = yield* Guests;
        const visits = yield* Visits;
        const events = yield* Events;

        yield* seedLocations;

        const you = yield* users.create(
          yield* decodeUser({
            email: " You@Example.com ",
            displayName: "You",
          }),
        );
        const neighbor = yield* users.create(
          yield* decodeUser({
            email: "neighbor@example.com",
            displayName: "Neighbor",
          }),
        );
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

        const slot = { locationId: GRIGGS_PARK.id, startsAt: fivePm };
        const yourVisit = yield* visits.schedule(you.id, {
          ...slot,
          guestIds: [william.id],
        });
        const neighborVisit = yield* visits.schedule(neighbor.id, {
          ...slot,
          guestIds: [birdie.id],
        });
        expect(neighborVisit.eventId).toBe(yourVisit.eventId);

        const schedule = yield* events.listByLocation(GRIGGS_PARK.id, range);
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
          displayName: you.displayName,
          photo: you.photo,
        });

        // Archiving Birdie cancels the neighbor's now-empty Visit only.
        yield* guests.archive(neighbor.id, birdie.id);
        const afterGuestArchive = yield* events.listByLocation(
          GRIGGS_PARK.id,
          range,
        );
        expect(afterGuestArchive).toMatchObject([
          { visits: [{ visitId: yourVisit.id }] },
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
