import { Result, Schema } from "effect";
import { Validation } from "effect/ui";

/** Builds a rule that shows the schema's own message for the check that failed. */
export const RuleFromSchema = <A, I>(schema: Schema.Codec<A, I>): Validation.Rule<I> => {
  const decode = Schema.decodeResult(schema);

  return Validation.Rule.fromSchema(schema, (value) =>
    Result.match(decode(value), { onFailure: (error) => error.message, onSuccess: () => "" }),
  );
};
