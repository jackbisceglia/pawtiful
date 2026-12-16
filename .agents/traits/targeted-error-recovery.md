---
name: targeted-error-recovery
subject: Effect code selecting failures for recovery or conversion to defects.
requirement: When errors already have discriminating tags, use Effect.catchTag
  or Effect.catchTags for selection by error kind. Avoid duplicating that
  classification with instanceof chains, type predicates or parallel registries.
  Preserve unrelated failures. Allow uniform transformations such as
  Effect.mapError, conditions within a tag such as a specific constraint, and
  predicates for genuinely untagged inputs.
purpose: Keep error selection aligned with the typed error channel and make the
  failures that escape visible.
---
A predicate accepting several tagged database and decoding error classes just to call Effect.die duplicates their tags. A catchTag over those tags with a shared handler is enough. Inspecting a cause after selecting the database tag can still be necessary.