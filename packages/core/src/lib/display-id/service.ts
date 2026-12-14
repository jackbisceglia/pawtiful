import { Context, Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";

import type { BrandedIdSchema } from "../id/service.js";

const DISPLAY_ID_ALPHABET =
  "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";
const DISPLAY_ID_LENGTH = 12;
const DISPLAY_ID_PATTERN = /^[A-Za-z0-9_-]{12}$/;

/**
 * Short, URL-safe IDs for public-facing entities (e.g., Location URLs and QR codes).
 */
export class DisplayId extends Context.Service<
  DisplayId,
  {
    readonly generate: Effect.Effect<string>;
    readonly makeFromBrandedSchema: <A>(
      schema: BrandedIdSchema<A>,
    ) => Effect.Effect<A>;
  }
>()("@pawtiful/core/DisplayId") {
  static SchemaBranded = <TBrand extends string>(
    brand: Parameters<typeof Schema.brand<TBrand>>[0],
  ) =>
    Schema.String.check(Schema.isPattern(DISPLAY_ID_PATTERN)).pipe(
      Schema.brand<TBrand>(brand),
    );
}

export const DisplayIdLayer = Layer.effect(
  DisplayId,
  Effect.gen(function* () {
    const crypto = yield* SecureRandom.SecureRandom;

    const generate: DisplayId["Service"]["generate"] = Effect.gen(function* () {
      const bytes = yield* crypto.randomBytes(DISPLAY_ID_LENGTH);
      let id = "";

      for (const byte of bytes) {
        id += DISPLAY_ID_ALPHABET[byte & 63] ?? "";
      }

      return id;
    }).pipe(Effect.withSpan("DisplayId.generate"));

    const makeFromBrandedSchema: DisplayId["Service"]["makeFromBrandedSchema"] =
      Effect.fn("DisplayId.makeFromBrandedSchema")((schema) =>
        generate.pipe(Effect.map(schema.make)),
      );

    return DisplayId.of({ generate, makeFromBrandedSchema });
  }),
);
