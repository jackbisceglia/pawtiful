---
name: browser-safe-contract-imports
subject: Core entity schema and error contracts and shared API contracts consumed by the browser.
requirement: >
  Import browser-safe contract files directly. Keep Drizzle, SQL tables, and
  implementations out of these contracts' dependency graphs, and import SQL
  tables through dedicated contract/sql.ts entry points in server code.
purpose: Keep domain and HTTP contracts reusable in the browser without pulling in database code.
---

A browser importing `Location` uses `locations/contract/schema.js`. A
persistence layer imports `locationsTable` from `locations/contract/sql.js`.
