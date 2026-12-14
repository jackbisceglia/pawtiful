---
name: contract-row-types
subject: Reusable database row types in core modules.
requirement: Derive reusable select and insert row types in the owning SQL
  contract and import them into implementations. Keep query-specific joins local
  when they have no shared meaning. Keep executable row mapping and validation
  in the implementation.
purpose: Let codecs and tests share a single definition of stored fields without
  exposing SQL to browser schemas.
---
