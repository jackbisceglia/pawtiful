---
name: core-module-boundaries
subject: Module contracts and how their consumers depend on them.
requirement: Have consumers depend on a module's public contract, never on its
  implementation. A contract declares what the module offers (types, schemas,
  errors, service interfaces, persistence schema) and may use a library's
  declarative vocabulary to do so. Executable behavior such as queries, codecs
  and layers stays in the implementation, private to the module and to the code
  that wires it up. Each contract file must load in every environment that
  imports it.
applicability: Applies to Pawtiful's own modules; how shared code adapts a
  third-party library, including reading its error internals when its public API
  lacks the detail, is outside this boundary. Type-only imports load nothing at
  runtime. Test and application wiring may import implementation layers.
purpose: Let a module's implementation change without forcing changes on its consumers.
---
Pawtiful's `contract/` (declarations) and `impl/` (behavior) layout expresses this boundary (ADR 0003). Web code imports `schema.ts`, `errors.ts` and `modules/api/contract/**`, so those files stay free of Drizzle. `contract/sql.ts` uses Drizzle's table builders to declare the persistence schema that other modules' foreign keys and queries depend on, and only server code imports it.

Complies: the Guests layer imports `usersTable` from `users/contract/sql.ts`.
Violates: the Guests layer imports `fromRow` from `users/impl/row.ts`.