import { Context, Effect, Layer, Schema } from "effect";
import { SecureRandom } from "effect/crypto";

export type BrandedIdSchema<A> = {
  readonly make: (value: string) => A;
};

/** Generates UUIDv4 identifiers for entity and authentication records. */
export class Id extends Context.Service<
  Id,
  {
    readonly generate: Effect.Effect<string>;
    readonly makeFromBrandedSchema: <A>(
      schema: BrandedIdSchema<A>,
    ) => Effect.Effect<A>;
  }
>()("@pawtiful/core/Id") {
  static SchemaBranded = <TBrand extends string>(
    brand: Parameters<typeof Schema.brand<TBrand>>[0],
  ) => Schema.String.check(Schema.isUUID()).pipe(Schema.brand<TBrand>(brand));
}

export const IdLayer = Layer.effect(
  Id,
  Effect.gen(function* () {
    const crypto = yield* SecureRandom.SecureRandom;

    const generate: Id["Service"]["generate"] = crypto
      .uuidV4()
      .pipe(Effect.withSpan("Id.generate"));

    const makeFromBrandedSchema: Id["Service"]["makeFromBrandedSchema"] =
      Effect.fn("Id.makeFromBrandedSchema")((schema) =>
        generate.pipe(Effect.map(schema.make)),
      );

    return Id.of({ generate, makeFromBrandedSchema });
  }),
);
