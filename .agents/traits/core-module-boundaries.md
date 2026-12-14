---
name: core-module-boundaries
subject: Module contracts and how their consumers depend on them.
requirement: >
  Have consumers depend on a module's public contract. Keep implementation
  dependencies private to the module and to the code that wires it up.
  Shared contracts should load in the environments of their consumers.
purpose: Let a module's implementation change without forcing changes on its consumers.
---

Pawtiful's `contract/` and `impl/` layout expresses this boundary. Web code
can import a Location schema without loading Drizzle. The Worker can
compose the Location service with its database-backed implementation.
