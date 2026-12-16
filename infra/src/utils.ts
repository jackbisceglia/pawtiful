import { Option } from "effect";

export const exactOptional = <Value, Result extends object>(
  value: Option.Option<Value>,
  whenSome: (value: Value) => Result,
): Result | Record<never, never> =>
  Option.isSome(value) ? whenSome(value.value) : {};
