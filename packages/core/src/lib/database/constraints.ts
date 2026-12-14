import { Option, Predicate } from "effect";

import { findCause } from "../effect/errors.js";
import type {
  ConstraintViolation,
  EffectDrizzleQueryError,
  PostgresErrorCode,
} from "./errors.js";

const SQLSTATE_PATTERN = /^[0-9A-Z]{5}$/;

const isDriverError = (link: object): link is { readonly code: string } =>
  Predicate.hasProperty(link, "code") &&
  Predicate.isString(link.code) &&
  SQLSTATE_PATTERN.test(link.code);

/**
 * Finds the PostgreSQL driver error beneath a failed query and returns its
 * SQLSTATE `code` and violated `constraint` name.
 *
 * The chain is `EffectDrizzleQueryError` -> Effect `Cause` -> `SqlError` ->
 * reason (e.g. `UniqueViolation`) -> driver error carrying `code`.
 */
export const constraintViolation = (
  error: EffectDrizzleQueryError,
): Option.Option<ConstraintViolation> =>
  Option.map(findCause(error.cause, isDriverError), (driver) => ({
    code: driver.code,
    constraint:
      Predicate.hasProperty(driver, "constraint") &&
      Predicate.isString(driver.constraint)
        ? driver.constraint
        : undefined,
  }));

/** True when `error` violated the named constraint with the given SQLSTATE. */
export const isConstraintViolation = (
  error: EffectDrizzleQueryError,
  code: PostgresErrorCode,
  constraint: string,
): boolean =>
  Option.match(constraintViolation(error), {
    onNone: () => false,
    onSome: (violation) =>
      violation.code === code && violation.constraint === constraint,
  });
