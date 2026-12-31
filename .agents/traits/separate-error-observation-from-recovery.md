---
name: separate-error-observation-from-recovery
subject: Effect pipelines where several tagged failures share a fallback and
  only some need diagnostics.
requirement: Use Effect.tapErrorTag for tag-specific diagnostics followed by one
  Effect.catchTag with the shared tags and fallback. Keep separate handlers when
  recovery differs.
purpose: Make the common recovery policy explicit and keep logging independent
  of the fallback.
---
