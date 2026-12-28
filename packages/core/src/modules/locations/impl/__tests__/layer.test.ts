import { describe, expect, layer } from "@effect/vitest";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Schema } from "effect";

import { TestLayer } from "../../../../__tests__/fixtures.js";
import { Database } from "../../../../lib/database/service.js";
import { LocationId, LocationInsert } from "../../contract/schema.js";
import { locationsTable } from "../../contract/sql.js";
import { Locations } from "../../contract/service.js";
import { GRIGGS_PARK, SEED_LOCATIONS } from "../catalog.js";
import { seedLocations } from "../seed.js";

const BASE: typeof LocationInsert.Encoded = {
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

const decodeLocationInsert = Schema.decodeSync(LocationInsert);
const makeLocation = (
  overrides: Partial<typeof LocationInsert.Encoded>,
): LocationInsert => decodeLocationInsert({ ...BASE, ...overrides });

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

        expect(location).toMatchObject({
          id: "test-alpha01",
          title: "Alpha Park",
          address: null,
          city: "Brookline",
          region: "MA",
          zip: "02445",
          country: "US",
          latitude: 42.3389,
          longitude: -71.1266,
        });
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
          const rows = yield* database.query.locationsTable.findMany({
            where: { id },
            columns: { createdAt: true },
          });

          expect(rows).toEqual([{ createdAt }]);
          expect(updated.title).toBe("Beta Park (Renamed)");
          expect(updated.zip).toBe("02445");
          expect(DateTime.toEpochMillis(updated.createdAt)).toBe(
            createdAt.getTime(),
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

        const all = yield* locations.list();
        const titles = all.map((location) => location.title);

        expect(all.length).toBeGreaterThanOrEqual(5);
        expect(titles).toEqual(titles.toSorted());

        const tiebreak = all
          .filter((location) => location.title === "Tiebreak Park")
          .map((location) => location.id);
        expect(tiebreak).toEqual(["list-same-01", "list-same-02"]);
      }),
    );

    it.effect("fails with LocationNotFound for a missing id", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const locationId = LocationId.make("missing-id01");
        const error = yield* locations.get(locationId).pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "LocationNotFound",
          locationId,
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
          timezone: "Not/AZone",
        });

        const error = yield* locations
          .get(LocationId.make("invalid-tz01"))
          .pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "SchemaError" });
      }),
    );
  });

  layer(TestLayer, layerOptions)("seeding", (it) => {
    it.effect(
      "refreshes catalog entries in place and keeps unrelated Locations",
      () =>
        Effect.gen(function* () {
          const locations = yield* Locations;
          const existing = yield* locations.upsert({
            ...GRIGGS_PARK,
            address: null,
          });
          const other = yield* locations.upsert(makeLocation({}));

          yield* seedLocations;
          yield* seedLocations;

          const all = yield* locations.list();
          expect(all).toHaveLength(SEED_LOCATIONS.length + 1);
          expect(all).toContainEqual(other);
          for (const entry of SEED_LOCATIONS) {
            expect(yield* locations.get(entry.id)).toMatchObject(entry);
          }

          const griggs = yield* locations.get(GRIGGS_PARK.id);
          expect(griggs.id).toBe("griggs-park1");
          expect(griggs.createdAt).toEqual(existing.createdAt);
          expect(griggs.address).toBe("33 Griggs Road");
          expect(griggs.city).toBe("Brookline");
          expect(griggs.zip).toBe("02446");
          expect(griggs.country).toBe("US");
        }),
    );
  });
});
