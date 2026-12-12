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

// The driver reports the constraint name several causes below the Drizzle error.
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
