import { expect, it } from "@effect/vitest";
import { DatabaseTest } from "@pawtiful/core/lib/database/testing";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import { GRIGGS_PARK } from "@pawtiful/core/modules/locations/impl/seed";
import { DateTime, Effect, Layer } from "effect";

import { seedDev } from "../seed-dev.js";

it.effect(
  "seeds both Locations and can restart without duplicating Visits",
  () =>
    Effect.gen(function* () {
      yield* seedDev;
      yield* seedDev;

      const locations = yield* Locations;
      expect((yield* locations.list()).map(({ title }) => title)).toEqual([
        "Griggs Park",
        "Larkspur Commons",
      ]);
      const from = yield* DateTime.now;
      const { schedule } = yield* locations.getWithSchedule(GRIGGS_PARK.id, {
        from,
        to: DateTime.add(from, { minutes: 30 }),
      });
      expect(schedule.map(({ visits }) => visits.length)).toEqual([1, 2]);
      expect(schedule[0]?.visits[0]).toMatchObject({
        user: { displayName: "Maya" },
        guests: [{ name: "Birdie" }],
      });
    }).pipe(
      Effect.provide(LocationsLayer.pipe(Layer.provideMerge(DatabaseTest()))),
    ),
  { timeout: 30000 },
);
