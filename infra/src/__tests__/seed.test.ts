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

import { seedLocationCatalog } from "../seed.js";

it.effect(
  "applies the Location catalog to the stage database only during deployment",
  () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const connectionUrl = Output.literal(yield* DatabaseTestUrl);
      const stack = Stack(
        "pawtiful",
        { providers: Layer.empty, state: inMemoryState() },
        seedLocationCatalog({
          id: Output.literal("test-role"),
          connectionUrl,
        }).pipe(Effect.as({})),
      );

      const deploy = Alchemist.plan({
        stack,
        stage: "dev_test",
        operation: "deploy",
      });
      const plan = yield* deploy;
      expect(plan.summary.run).toBe(1);
      expect(yield* database.query.locationsTable.findMany()).toEqual([]);

      yield* Alchemist.apply(plan);
      expect(yield* database.query.locationsTable.findMany()).toMatchObject([
        { id: "griggs-park1", title: "Griggs Park", address: "33 Griggs Road" },
      ]);
      expect((yield* deploy).summary.run).toBe(0);
    }).pipe(Effect.provide([Alchemist.layer(), DatabaseTest()])),
  30_000,
);
