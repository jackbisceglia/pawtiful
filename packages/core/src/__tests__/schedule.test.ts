import { describe, expect, layer } from "@effect/vitest";
import { DateTime, Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { TestClock } from "effect/testing";

import { DatabaseTest } from "../lib/database/testing.js";
import { IdLayer } from "../lib/id/service.js";
import { QuarterHourUtcFromString } from "../lib/schema.js";
import { Events } from "../modules/events/contract/service.js";
import { EventsLayer } from "../modules/events/impl/layer.js";
import { CreateGuestInput } from "../modules/guests/contract/schema.js";
import { Guests } from "../modules/guests/contract/service.js";
import { GuestsLayer } from "../modules/guests/impl/layer.js";
import { EventTimeRange } from "../modules/events/contract/schema.js";
import { LocationId } from "../modules/locations/contract/schema.js";
import { Locations } from "../modules/locations/contract/service.js";
import { LocationsLayer } from "../modules/locations/impl/layer.js";
import { GRIGGS_PARK, seedLocations } from "../modules/locations/impl/seed.js";
import { CreateUserInput } from "../modules/users/contract/schema.js";
import { Users } from "../modules/users/contract/service.js";
import { UsersLayer } from "../modules/users/impl/layer.js";
import { Visits } from "../modules/visits/contract/service.js";
import { VisitsLayer } from "../modules/visits/impl/layer.js";

/*
 * The MVP stories end to end on the real layers and the checked-in migration:
 * schedule a Visit to Griggs Park, and check who else is going.
 */

const IdLive = IdLayer.pipe(Layer.provide(SecureRandom.layerWebCrypto));
const Base = Layer.merge(DatabaseTest(), IdLive);
const EventsLive = EventsLayer.pipe(Layer.provide(Base));
const VisitsLive = VisitsLayer.pipe(
  Layer.provideMerge(EventsLive),
  Layer.provide(Base),
);
const AppLayer = Layer.mergeAll(UsersLayer, GuestsLayer, LocationsLayer).pipe(
  Layer.provideMerge(VisitsLive),
  Layer.provide(Base),
);

const decodeSlot = Schema.decodeUnknownSync(QuarterHourUtcFromString);
const fivePm = decodeSlot("2026-12-05T22:00:00.000Z"); // 5:00 PM in Brookline
const range = Schema.decodeSync(EventTimeRange)({
  from: "2026-12-05T05:00:00.000Z",
  to: "2026-12-06T05:00:00.000Z",
});
const photo = "https://example.com/dog.png";

describe("schedule", () => {
  layer(AppLayer, { timeout: "30 seconds" })("MVP stories", (it) => {
    it.effect("schedules, shows attendees, and prunes on archive", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(
          DateTime.toEpochMillis(DateTime.makeUnsafe("2026-12-05T15:00:00Z")),
        );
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

    it.effect("reports a missing Location on schedule reads", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const events = yield* Events;
        const missingId = LocationId.make("unknown-park");

        expect(yield* locations.get(missingId).pipe(Effect.flip)).toMatchObject(
          { _tag: "LocationNotFound" },
        );
        expect(
          yield* events.listByLocation(missingId, range).pipe(Effect.flip),
        ).toMatchObject({ _tag: "LocationNotFound" });
      }),
    );
  });
});
