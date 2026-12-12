import { describe, expect, layer } from "@effect/vitest";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Layer, Schema } from "effect";

import { Database } from "../../../../lib/database/service.js";
import { DatabaseTest } from "../../../../lib/database/testing.js";
import { LocationNotFound } from "../../contract/errors.js";
import { LocationId, LocationInsert } from "../../contract/schema.js";
import { locationsTable } from "../../contract/sql.js";
import { Locations } from "../../contract/service.js";
import { LocationsLayer } from "../layer.js";
import { GRIGGS_PARK, SEED_LOCATIONS, seedLocations } from "../seed.js";

const BASE: Schema.Codec.Encoded<typeof LocationInsert> = {
  id: "test-loc-001",
  title: "Test Park",
  address: null,
  city: "Brookline",
  region: "MA",
  zip: "02446",
  country: "US",
  latitude: 42.3389,
  longitude: -71.1266,
  timezone: "America/New_York",
};

const makeLocation = (
  overrides: Partial<Schema.Codec.Encoded<typeof LocationInsert>>,
): LocationInsert =>
  Schema.decodeSync(LocationInsert)({ ...BASE, ...overrides });

const locationId = (value: string): LocationId =>
  Schema.decodeSync(LocationId)(value);

const TestLayer = LocationsLayer.pipe(Layer.provideMerge(DatabaseTest()));

const layerOptions = { timeout: "30 seconds" } as const;

describe("Locations", () => {
  layer(TestLayer, layerOptions)("layer", (it) => {
    it.effect("upserts a Location and reads it back", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const input = makeLocation({
          id: "test-alpha01",
          title: "Alpha Park",
          zip: "02445",
        });

        yield* locations.upsert(input);
        const location = yield* locations.get(input.id);

        expect(location.id).toBe("test-alpha01");
        expect(location.title).toBe("Alpha Park");
        expect(location.address).toBeNull();
        expect(location.city).toBe("Brookline");
        expect(location.region).toBe("MA");
        expect(location.zip).toBe("02445");
        expect(location.country).toBe("US");
        expect(location.latitude).toBe(42.3389);
        expect(location.longitude).toBe(-71.1266);
        expect(DateTime.zoneToString(location.timezone)).toBe(
          "America/New_York",
        );
      }),
    );

    it.effect(
      "upserts in place, preserving createdAt and bumping updatedAt",
      () =>
        Effect.gen(function* () {
          const locations = yield* Locations;
          const database = yield* Database;
          const id = "test-beta001";
          const createdAt = new Date("2026-01-02T03:04:05.000Z");

          yield* locations.upsert(makeLocation({ id, title: "Beta Park" }));
          yield* database
            .update(locationsTable)
            .set({ createdAt, updatedAt: createdAt })
            .where(eq(locationsTable.id, id));

          const updated = yield* locations.upsert(
            makeLocation({ id, title: "Beta Park (Renamed)", zip: "02445" }),
          );
          const rows = yield* database
            .select()
            .from(locationsTable)
            .where(eq(locationsTable.id, id));

          expect(rows).toHaveLength(1);
          expect(updated.title).toBe("Beta Park (Renamed)");
          expect(updated.zip).toBe("02445");
          expect(DateTime.toEpochMillis(updated.createdAt)).toBe(
            createdAt.getTime(),
          );
          expect(rows[0]?.createdAt.toISOString()).toBe(
            createdAt.toISOString(),
          );
          expect(DateTime.toEpochMillis(updated.updatedAt)).toBeGreaterThan(
            createdAt.getTime(),
          );
        }),
    );

    it.effect("lists every Location ordered by title and then id", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;

        yield* locations.upsert(
          makeLocation({ id: "list-z-00002", title: "Zeta Field" }),
        );
        yield* locations.upsert(
          makeLocation({ id: "list-a-00001", title: "Aardvark Park" }),
        );
        yield* locations.upsert(
          makeLocation({ id: "list-b-00003", title: "Brookline Common" }),
        );
        yield* locations.upsert(
          makeLocation({ id: "list-same-02", title: "Tiebreak Park" }),
        );
        yield* locations.upsert(
          makeLocation({ id: "list-same-01", title: "Tiebreak Park" }),
        );

        const all = yield* locations.list;
        const titles = all.map((location) => location.title);

        expect(all.length).toBeGreaterThanOrEqual(5);
        expect(titles).toEqual(
          [...titles].sort((left, right) =>
            left < right ? -1 : left > right ? 1 : 0,
          ),
        );

        const tiebreak = all
          .filter((location) => location.title === "Tiebreak Park")
          .map((location) => location.id);
        expect(tiebreak).toEqual(["list-same-01", "list-same-02"]);
      }),
    );

    it.effect("fails with LocationNotFound for a missing id", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const error = yield* Effect.flip(
          locations.get(locationId("missing-id01")),
        );

        expect(error).toBeInstanceOf(LocationNotFound);
        expect(error).toMatchObject({
          _tag: "LocationNotFound",
          locationId: "missing-id01",
        });
      }),
    );

    it.effect("rejects an invalid timezone stored in the database", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const database = yield* Database;

        yield* database.insert(locationsTable).values({
          ...BASE,
          id: "invalid-tz01",
          title: "Invalid Timezone Park",
          // The DDL does not constrain timezone, so a bad write is only caught
          // by the validated row codec on read.
          timezone: "Not/AZone",
        });

        const error = yield* Effect.flip(
          locations.get(locationId("invalid-tz01")),
        );

        expect(error._tag).toBe("SchemaError");
      }),
    );
  });

  layer(TestLayer, layerOptions)("seeding", (it) => {
    it.effect("seeds every Location once across repeated runs", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;

        yield* seedLocations;
        yield* seedLocations;

        const all = yield* locations.list;
        expect(all).toHaveLength(SEED_LOCATIONS.length);
        expect(all.map(({ id, title }) => ({ id, title }))).toEqual([
          { id: GRIGGS_PARK.id, title: "Griggs Park" },
        ]);

        const griggs = yield* locations.get(GRIGGS_PARK.id);
        expect(GRIGGS_PARK.id).toMatch(/^[A-Za-z0-9_-]{12}$/);
        expect(griggs.city).toBe("Brookline");
        expect(griggs.zip).toBe("02446");
        expect(griggs.country).toBe("US");
      }),
    );
  });
});
