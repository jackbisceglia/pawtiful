import { Option, Schema } from "effect";

const decodeString = Schema.decodeUnknownOption(Schema.String);

/** Formats a value for diagnostics, using a fallback if it cannot be represented as JSON. */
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

export const exactOptionalFromOption = <Value, Result extends object>(
  value: Option.Option<Value>,
  whenSome: (value: Value) => Result,
): Result | Record<never, never> =>
  Option.isSome(value) ? whenSome(value.value) : {};
