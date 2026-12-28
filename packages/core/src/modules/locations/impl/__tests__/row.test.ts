import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Schema } from "effect";

import { LocationInsert } from "../../contract/schema.js";
import type { LocationRow } from "../../contract/sql.js";
import { GRIGGS_PARK } from "../catalog.js";
import { fromRow, toInsert } from "../row.js";

const valid: typeof LocationInsert.Encoded = {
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

const decodeLocationInsert = Schema.decodeEffect(LocationInsert);

const row: LocationRow = {
  ...valid,
  id: "row-test-001",
  title: "Row Test Park",
  createdAt: new Date("2026-12-05T22:00:00.000Z"),
  updatedAt: new Date("2026-12-05T22:15:00.000Z"),
};

describe("locations row codec", () => {
  it.effect("decodes a stored row into a Location", () =>
    Effect.gen(function* () {
      const location = yield* fromRow(row);

      expect(location.title).toBe("Row Test Park");
      expect(location.createdAt).toEqual(
        DateTime.makeUnsafe("2026-12-05T22:00:00.000Z"),
      );
      expect(location.updatedAt).toEqual(
        DateTime.makeUnsafe("2026-12-05T22:15:00.000Z"),
      );
      expect(DateTime.zoneToString(location.timezone)).toBe("America/New_York");
    }),
  );

  it.effect("rejects an invalid stored timezone with a SchemaError", () =>
    Effect.gen(function* () {
      const error = yield* fromRow({ ...row, timezone: "Not/AZone" }).pipe(
        Effect.flip,
      );

      expect(error).toMatchObject({ _tag: "SchemaError" });
    }),
  );

  it.effect("encodes a LocationInsert into table columns", () =>
    Effect.gen(function* () {
      const insert = yield* toInsert(GRIGGS_PARK);

      expect(insert).toEqual({
        ...valid,
        id: "griggs-park1",
        title: "Griggs Park",
        address: "33 Griggs Road",
      });
      expect(GRIGGS_PARK.id).toMatch(/^[A-Za-z0-9_-]{12}$/);
    }),
  );
});

describe("LocationInsert", () => {
  it.effect("accepts valid values", () =>
    Effect.gen(function* () {
      const decoded = yield* decodeLocationInsert(valid);

      expect(decoded.id).toBe("decode-test1");
    }),
  );

  it.effect("rejects a latitude outside [-90, 90]", () =>
    Effect.gen(function* () {
      const error = yield* decodeLocationInsert({
        ...valid,
        latitude: 91,
      }).pipe(Effect.flip);

      expect(error).toMatchObject({ _tag: "SchemaError" });
    }),
  );

  it.effect("rejects a lowercase country code", () =>
    Effect.gen(function* () {
      const error = yield* decodeLocationInsert({
        ...valid,
        country: "us",
      }).pipe(Effect.flip);

      expect(error).toMatchObject({ _tag: "SchemaError" });
    }),
  );

  it.effect("rejects an invalid IANA timezone", () =>
    Effect.gen(function* () {
      const error = yield* decodeLocationInsert({
        ...valid,
        timezone: "Not/AZone",
      }).pipe(Effect.flip);

      expect(error).toMatchObject({ _tag: "SchemaError" });
    }),
  );
});
