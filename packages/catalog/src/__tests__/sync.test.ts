import { expect, it } from "@effect/vitest";
import { Database } from "@pawtiful/core/lib/database/service";
import { DatabaseTest } from "@pawtiful/core/lib/database/testing";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import { Effect, Layer } from "effect";

import { GriggsPark, Locations } from "../index.js";
import { syncLocations } from "../sync.js";

const SyncTestLayer = LocationsLayer.pipe(Layer.provideMerge(DatabaseTest()));

it.effect(
  "upserts catalog Locations in a transaction without replacing other rows",
  () =>
    Effect.gen(function* () {
      const database = yield* Database;

      yield* syncLocations([
        { ...GriggsPark, address: "Old address" },
        { ...GriggsPark, id: "unlisted-001", title: "Other Park" },
      ]);

      const griggs = database.query.locationsTable.findFirst({
        where: { id: GriggsPark.id },
      });
      const original = yield* griggs;
      expect(original?.address).toBe("Old address");

      yield* syncLocations(Locations);

      expect(yield* griggs).toMatchObject({
        ...GriggsPark,
        createdAt: original?.createdAt,
      });
      expect(
        yield* database.query.locationsTable.findFirst({
          where: { id: "unlisted-001" },
        }),
      ).toMatchObject({ title: "Other Park" });
    }).pipe(Effect.provide(SyncTestLayer)),
  30_000,
);
