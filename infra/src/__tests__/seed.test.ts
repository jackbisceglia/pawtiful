import { expect, it } from "@effect/vitest";
import { Database } from "@pawtiful/core/lib/database/service";
import {
  DatabaseTest,
  DatabaseTestUrl,
} from "@pawtiful/core/lib/database/testing";
import { Stack } from "alchemy";
import * as Alchemist from "alchemy/Alchemist";
import * as Output from "alchemy/Output";
import { inMemoryState } from "alchemy/State";
import { Effect, Layer } from "effect";

import { GRIGGS_PARK, LocationCatalog } from "../catalog.js";
import { seedLocationCatalog } from "../seed.js";

it.effect(
  "seeds on deploy and refreshes edited Locations without replacing other rows",
  () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const role = {
        id: Output.literal("test-role"),
        connectionUrl: Output.literal(yield* DatabaseTestUrl),
      };
      const state = inMemoryState();
      const deploy = (entries: typeof LocationCatalog) =>
        Alchemist.plan({
          stack: Stack(
            "pawtiful",
            { providers: Layer.empty, state },
            seedLocationCatalog(role, entries).pipe(Effect.as({})),
          ),
          stage: "dev_test",
          operation: "deploy",
        });

      const initial = yield* deploy([
        { ...GRIGGS_PARK, address: "Old address" },
        { ...GRIGGS_PARK, id: "unlisted-001", title: "Other Park" },
      ]);
      expect(yield* database.query.locationsTable.findMany()).toEqual([]);
      yield* Alchemist.apply(initial);
      const griggs = database.query.locationsTable.findFirst({
        where: { id: "griggs-park1" },
      });
      const original = yield* griggs;
      expect(original?.address).toBe("Old address");

      const update = yield* deploy(LocationCatalog);
      expect(update.summary.run).toBe(1);
      yield* Alchemist.apply(update);
      expect(yield* griggs).toMatchObject({
        ...GRIGGS_PARK,
        createdAt: original?.createdAt,
      });
      expect(
        yield* database.query.locationsTable.findFirst({
          where: { id: "unlisted-001" },
        }),
      ).toMatchObject({ title: "Other Park" });
      expect((yield* deploy(LocationCatalog)).summary.run).toBe(0);
    }).pipe(Effect.provide([Alchemist.layer(), DatabaseTest()])),
  30_000,
);
