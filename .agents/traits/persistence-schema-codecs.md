---
name: persistence-schema-codecs
subject: Storage-to-domain conversion in core entity modules backed by Drizzle.
requirement: >
  Keep the Effect domain schemas and Drizzle table definitions independent.
  In impl/row.ts, map a Drizzle-inferred select row to the domain schema's
  encoded shape and validate it with Schema.decodeEffect. Use
  Schema.encodeEffect for insert inputs and return a Drizzle-inferred insert row.
purpose: Enforce domain invariants and convert persisted representations in one place.
---

`fromRow` can convert an Event's PostgreSQL `Date` into the ISO string its
domain schema expects. `toInsert` can convert the encoded timestamp back to a
`Date` for Drizzle.
