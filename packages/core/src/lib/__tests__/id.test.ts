import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";

import { Id, IdLayer } from "../id/service.js";
import { UserId } from "../../modules/users/schema.js";

const TestIdLayer = IdLayer.pipe(Layer.provide(SecureRandom.layerWebCrypto));

describe("Id", () => {
  it.effect("generates valid 21-character URL-safe NanoIDs", () =>
    Effect.gen(function* () {
      const id = yield* Id;
      const value = yield* id.generate;

      expect(value).toMatch(/^[A-Za-z0-9_-]{21}$/);
    }).pipe(Effect.provide(TestIdLayer)),
  );

  it.effect("generates branded IDs matching the schema", () =>
    Effect.gen(function* () {
      const id = yield* Id;
      const userId = yield* id.makeFromBrandedSchema(UserId);

      expect(Schema.is(UserId)(userId)).toBe(true);
    }).pipe(Effect.provide(TestIdLayer)),
  );
});
