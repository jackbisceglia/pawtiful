import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";

import { LocationId } from "../../modules/locations/contract/schema.js";
import { UserId } from "../../modules/users/contract/schema.js";
import { DisplayId, DisplayIdLayer } from "../display-id/service.js";
import { Id, IdLayer } from "../id/service.js";

const TestIdLayer = Layer.merge(IdLayer, DisplayIdLayer).pipe(
  Layer.provide(SecureRandom.layerWebCrypto),
);

describe("Id", () => {
  it.effect("generates valid UUIDv4 values", () =>
    Effect.gen(function* () {
      const id = yield* Id;
      const value = yield* id.generate;

      expect(Schema.is(Schema.String.check(Schema.isUUID()))(value)).toBe(true);
    }).pipe(Effect.provide(TestIdLayer)),
  );

  it.effect("generates branded UUIDs matching the schema", () =>
    Effect.gen(function* () {
      const id = yield* Id;
      const userId = yield* id.makeFromBrandedSchema(UserId);

      expect(Schema.is(UserId)(userId)).toBe(true);
    }).pipe(Effect.provide(TestIdLayer)),
  );
});

describe("DisplayId", () => {
  it.effect("generates valid 12-character URL-safe display IDs", () =>
    Effect.gen(function* () {
      const displayId = yield* DisplayId;
      const value = yield* displayId.generate;

      expect(value).toMatch(/^[A-Za-z0-9_-]{12}$/);
    }).pipe(Effect.provide(TestIdLayer)),
  );

  it.effect("generates branded display IDs matching the schema", () =>
    Effect.gen(function* () {
      const displayId = yield* DisplayId;
      const locationId = yield* displayId.makeFromBrandedSchema(LocationId);

      expect(Schema.is(LocationId)(locationId)).toBe(true);
    }).pipe(Effect.provide(TestIdLayer)),
  );
});
