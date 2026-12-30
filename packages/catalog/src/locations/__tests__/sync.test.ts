import { expect, it } from "@effect/vitest";
import { Database } from "@pawtiful/core/lib/database/service";
import { DatabaseTest } from "@pawtiful/core/lib/database/testing";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import { Array, Effect, Layer, Option } from "effect";

import { Locations } from "../index.js";
import { syncLocations } from "../sync.js";

const SyncTestLayer = Layer.provideMerge(LocationsLayer, DatabaseTest());

it.effect(
  "upserts catalog Locations in a transaction without replacing other rows",
  () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const griggsLocationId = "71P7DywiePQt";
      const griggs = Option.getOrThrow(
        Array.findFirst(
          Locations,
          (location) => location.id === griggsLocationId,
        ),
      );

      yield* syncLocations([
        { ...griggs, address: "Old address" },
        { ...griggs, id: "unlisted-001", title: "Other Park" },
      ]);

      const griggsRow = database.query.locationsTable.findFirst({
        where: { id: griggs.id },
      });
      const original = yield* griggsRow;
      expect(original?.address).toBe("Old address");

      yield* syncLocations(Locations);

      expect(yield* griggsRow).toMatchObject({
        ...griggs,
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
