---
name: core-module-boundaries
subject: Files and imports in modules under packages/core/src/modules.
requirement: >
  Use contract/ for declarative module schemas, errors, service tags, and
  table DDL. Put executable implementation and module tests in optional impl/.
  Outside callers access the module through contract/ and import from impl/
  only at top-level app, Worker, or test layer composition.
purpose: Give callers a stable contract and keep implementation details local to the owning module.
---

Modules whose runtime lives in another package, such as API and Auth, can
contain only `contract/`.
