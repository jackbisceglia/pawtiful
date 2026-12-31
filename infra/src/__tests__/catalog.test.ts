import { expect, it } from "@effect/vitest";
import { Locations } from "@pawtiful/catalog/locations";
import type { LocationCatalogInput } from "@pawtiful/catalog/locations/schema";
import { Database } from "@pawtiful/core/lib/database/service";
import {
  DatabaseTest,
  DatabaseTestUrl,
} from "@pawtiful/core/lib/database/testing";
import { Stack } from "alchemy";
import * as Alchemist from "alchemy/Alchemist";
import * as Output from "alchemy/Output";
import { inMemoryState } from "alchemy/State";
import { Array, Effect, Layer, Option } from "effect";

import { syncLocationCatalog } from "../catalog.js";

it.effect(
  "syncs on deploy and refreshes edited Locations without replacing other rows",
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
      const role = {
        id: Output.literal("test-role"),
        connectionUrl: Output.literal(yield* DatabaseTestUrl),
      };
      const state = inMemoryState();
      const deploy = (entries: LocationCatalogInput) =>
        Alchemist.plan({
          stack: Stack(
            "pawtiful",
            { providers: Layer.empty, state },
            syncLocationCatalog(role, entries).pipe(Effect.as({})),
          ),
          stage: "dev_test",
          operation: "deploy",
        });

      const initial = yield* deploy([
        { ...griggs, address: "Old address" },
        { ...griggs, id: "unlisted-001", title: "Other Park" },
      ]);
      expect(yield* database.query.locationsTable.findMany()).toEqual([]);
      yield* Alchemist.apply(initial);
      const griggsRow = database.query.locationsTable.findFirst({
        where: { id: griggs.id },
      });
      const original = yield* griggsRow;
      expect(original?.address).toBe("Old address");

      const update = yield* deploy(Locations);
      expect(update.summary.run).toBe(1);
      yield* Alchemist.apply(update);
      expect(yield* griggsRow).toMatchObject({
        ...griggs,
        createdAt: original?.createdAt,
      });
      expect(
        yield* database.query.locationsTable.findFirst({
          where: { id: "unlisted-001" },
        }),
      ).toMatchObject({ title: "Other Park" });
      expect((yield* deploy(Locations)).summary.run).toBe(0);
    }).pipe(Effect.provide([Alchemist.layer(), DatabaseTest()])),
  30_000,
);
