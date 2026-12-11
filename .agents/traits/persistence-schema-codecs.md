---
name: persistence-schema-codecs
subject: Drizzle records crossing a boundary between stored values and domain values.
requirement: >
  Decode selected rows with the domain's read schema and encode new or updated
  values with the relevant write schema wherever the boundary relies on
  validation or representation changes.
purpose: Enforce domain invariants and convert persisted representations in one place.
---

A returned Event can be decoded before leaving the persistence service so its
branded ID and variant details are checked by the Event schema.
