---
name: core-module-errors
subject: Typed errors defined by core modules.
requirement: Define each module's tagged errors together in its
  contract/errors.ts with Schema.TaggedError and the module's brand pattern.
  Include fieldless errors used only for internal retries. Keep the retry
  behavior in the implementation.
applicability: Production modules under packages/core/src/modules/.
purpose: Keep module errors discoverable in one place and consistent with the
  project's schema definitions.
---
See ADR 0003 and the Events module. An error handled inside the layer need not appear in the service's public error union.