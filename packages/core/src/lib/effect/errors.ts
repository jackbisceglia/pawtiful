import { Cause, Option, Predicate } from "effect";

const MAX_CAUSE_DEPTH = 6;

/**
 * Walks an error's `cause` chain, starting at `error` itself, and returns the
 * first link that satisfies `refinement`. Effect `Cause`s along the way are
 * squashed to their underlying error.
 */
export const findCause = <A extends object>(
  error: unknown,
  refinement: (link: object) => link is A,
): Option.Option<A> => {
  let current = error;

  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth++) {
    if (Cause.isCause(current)) current = Cause.squash(current);
    if (!Predicate.isObject(current)) return Option.none();
    if (refinement(current)) return Option.some(current);

    current = Predicate.hasProperty(current, "cause")
      ? current.cause
      : undefined;
  }

  return Option.none();
};
