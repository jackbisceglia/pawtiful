import { Context, Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";

const NANOID_ALPHABET =
  "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";
const NANOID_LENGTH = 21;
const NANOID_PATTERN = /^[A-Za-z0-9_-]{21}$/;

/**
 * Accepts branded ID schemas by their construction surface only, without
 * forcing the full Schema type/inference machinery into the service contract.
 */
export type BrandedIdSchema<A> = {
  readonly make: (value: string) => A;
};

export class Id extends Context.Service<
  Id,
  {
    readonly generate: Effect.Effect<string>;
    readonly makeFromBrandedSchema: <A>(
      schema: BrandedIdSchema<A>,
    ) => Effect.Effect<A>;
  }
>()("@pawtiful/core/Id") {
  /**
   * Pure helper for defining branded NanoID schemas while keeping ID schema
   * construction under the same module-level `Id` API as runtime generation.
   */
  static SchemaBranded = <TBrand extends string>(
    brand: Parameters<typeof Schema.brand<TBrand>>[0],
  ) =>
    Schema.String.check(Schema.isPattern(NANOID_PATTERN)).pipe(
      Schema.brand<TBrand>(brand),
    );
}

export const IdLayer = Layer.effect(
  Id,
  Effect.gen(function* () {
    const crypto = yield* SecureRandom.SecureRandom;

    const generate: Id["Service"]["generate"] = Effect.gen(function* () {
      const bytes = yield* crypto.randomBytes(NANOID_LENGTH);
      let id = "";

      for (const byte of bytes) {
        id += NANOID_ALPHABET[byte & 63] ?? "";
      }

      return id;
    }).pipe(Effect.withSpan("Id.generate"));

    const makeFromBrandedSchema: Id["Service"]["makeFromBrandedSchema"] =
      Effect.fn("Id.makeFromBrandedSchema")((schema) =>
        generate.pipe(Effect.map(schema.make)),
      );

    return Id.of({ generate, makeFromBrandedSchema });
  }),
);
