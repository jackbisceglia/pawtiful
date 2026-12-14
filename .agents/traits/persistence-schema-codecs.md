---
name: persistence-schema-codecs
subject: Data crossing between persistence and the domain.
requirement: >
  Validate and decode stored records before returning them as domain values.
  Keep conversion between storage and domain representations at the
  persistence boundary.
applicability: Column type labels in table definitions (`$type<...>`) are
  exempt. They only describe the stored shape; rows are always decoded into
  the domain model by the row codec.
purpose: Enforce domain invariants and convert persisted representations in one place.
---

In an Event row codec, `fromRow` can map a PostgreSQL `Date` to the ISO
string expected by the Event schema and validate it with
`Schema.decodeEffect`. `toInsert` can encode the domain input and convert
the timestamp back to a `Date` for Drizzle.
