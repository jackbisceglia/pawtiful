import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";

/** Renders the last successful query value when a refresh fails. Only a failure without data reaches onFailure. */
export const MatchQueryState = <A, E, Initial, Failure, Success>(
  result: AsyncResult.AsyncResult<A, E>,
  { onInitial, onFailure, onSuccess }: {
    readonly onInitial: () => Initial;
    readonly onFailure: (failure: AsyncResult.Failure<A, E>) => Failure;
    readonly onSuccess: (value: A) => Success;
  },
) => {
  const render = ({ value }: AsyncResult.Success<A, E>) => onSuccess(value);

  return AsyncResult.match(result, {
    onInitial,
    onFailure: (failure) =>
      Option.match(failure.previousSuccess, {
        onSome: render,
        onNone: () => onFailure(failure),
      }),
    onSuccess: render,
  });
};
