import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Schema } from "effect";

import { LocationInsert } from "../../contract/schema.js";
import { locationsTable } from "../../contract/sql.js";
import { fromRow, toInsert } from "../row.js";
import { GRIGGS_PARK } from "../seed.js";

const VALID = {
  id: "decode-test1",
  title: "Decode Test Park",
  address: null,
  city: "Brookline",
  region: "MA",
  zip: "02446",
  country: "US",
  latitude: 42.3389,
  longitude: -71.1266,
  timezone: "America/New_York",
};

const decodeLocationInsert = (
  overrides: Partial<Schema.Codec.Encoded<typeof LocationInsert>>,
) =>
  Schema.decodeEffect(LocationInsert)({ ...VALID, ...overrides }).pipe(
    Effect.flip,
  );

const row = (
  overrides: Partial<typeof locationsTable.$inferSelect> = {},
): typeof locationsTable.$inferSelect => ({
  id: "row-test-001",
  title: "Row Test Park",
  address: null,
  city: "Brookline",
  region: "MA",
  zip: "02446",
  country: "US",
  latitude: 42.3389,
  longitude: -71.1266,
  timezone: "America/New_York",
  createdAt: new Date("2026-12-05T22:00:00.000Z"),
  updatedAt: new Date("2026-12-05T22:15:00.000Z"),
  ...overrides,
});

describe("locations row codec", () => {
  it.effect("decodes a stored row into a Location", () =>
    Effect.gen(function* () {
      const location = yield* fromRow(row());

      expect(location.title).toBe("Row Test Park");
      expect(DateTime.toEpochMillis(location.createdAt)).toBe(
        Date.parse("2026-12-05T22:00:00.000Z"),
      );
      expect(DateTime.toEpochMillis(location.updatedAt)).toBe(
        Date.parse("2026-12-05T22:15:00.000Z"),
      );
      expect(DateTime.zoneToString(location.timezone)).toBe("America/New_York");
    }),
  );

  it.effect("rejects an invalid stored timezone with a SchemaError", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(fromRow(row({ timezone: "Not/AZone" })));

      expect(error._tag).toBe("SchemaError");
    }),
  );

  it.effect("encodes a LocationInsert into table columns", () =>
    Effect.gen(function* () {
      const insert = yield* toInsert(GRIGGS_PARK);

      expect(insert).toMatchObject({
        id: "griggs-park1",
        title: "Griggs Park",
        address: null,
        city: "Brookline",
        region: "MA",
        zip: "02446",
        country: "US",
        latitude: 42.3389,
        longitude: -71.1266,
        timezone: "America/New_York",
      });
      expect(GRIGGS_PARK.id).toMatch(/^[A-Za-z0-9_-]{12}$/);
    }),
  );
});

describe("LocationInsert", () => {
  it.effect("accepts valid values", () =>
    Effect.gen(function* () {
      const decoded = yield* Schema.decodeEffect(LocationInsert)(VALID);

      expect(decoded.id).toBe("decode-test1");
    }),
  );

  it.effect("rejects a latitude outside [-90, 90]", () =>
    Effect.gen(function* () {
      const error = yield* decodeLocationInsert({ latitude: 91 });

      expect(error._tag).toBe("SchemaError");
    }),
  );

  it.effect("rejects a lowercase country code", () =>
    Effect.gen(function* () {
      const error = yield* decodeLocationInsert({ country: "us" });

      expect(error._tag).toBe("SchemaError");
    }),
  );

  it.effect("rejects an invalid IANA timezone", () =>
    Effect.gen(function* () {
      const error = yield* decodeLocationInsert({ timezone: "Not/AZone" });

      expect(error._tag).toBe("SchemaError");
    }),
  );
});
