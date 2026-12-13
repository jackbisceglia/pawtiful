import { Option, Schema } from "effect";

const decodeString = Schema.decodeUnknownOption(Schema.String);

/** For diagnostics only. Returns the fallback when JSON serialization fails. */
export const serialize = (value: unknown, fallback?: string): string => {
  const fallbackValue = fallback ?? "<unserializable>";

  try {
    return Option.getOrElse(
      decodeString(JSON.stringify(value)),
      () => fallbackValue,
    );
  } catch {
    return fallbackValue;
  }
};

export const exactOptional = <Value, Result extends object>(
  value: Value | undefined,
  whenDefined: (value: Value) => Result,
): Result | Record<never, never> =>
  value === undefined ? {} : whenDefined(value);
