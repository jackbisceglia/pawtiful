---
name: error-translation
subject: Code that catches an error and fails with a different one.
requirement: Replace an error only when the replacement tells the caller
  something they can act on. For an expected condition the code recognizes, fail
  with a domain error that carries domain facts and leaves out infrastructure
  details. For an unexpected failure that must be wrapped, keep the original
  error as the cause and name the operation that failed. Otherwise let the error
  through unchanged. Never swap an error for a vaguer one that drops its cause.
  Include only context that is safe to log.
applicability: An error raised inside a named `Effect.fn` span already names its
  operation, so letting it through unchanged complies.
purpose: Callers get errors they can act on, operators can trace any failure
  back to its origin, and infrastructure details stay out of domain contracts.
---
Expected condition, domain error: a unique violation on `users_email_idx` becomes `UserAlreadyExists({ email })`, and a foreign key violation on `location_id` becomes `LocationNotFound`. Use `isConstraintViolation` from `packages/core/src/lib/database/constraints.ts` to recognize them.

Unexpected failure: let `EffectDrizzleQueryError` out of `Effect.fn("Visits.get")` unchanged, or wrap it as `{ operation: "Visits.get", cause }`.

Not compliant: `Effect.mapError(() => new VisitsError({ message: "failed" }))` drops the cause and doesn't say which operation failed.