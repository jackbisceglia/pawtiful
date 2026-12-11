---
name: effect-test-dependency-layers
subject: Effect tests that replace dependencies of the service or handler under test.
requirement: >
  Run the behavior under test with its production implementation and provide
  substitutes for its dependencies as test Layers through the same Effect
  service tags.
purpose: Exercise production behavior through its real entry point with deterministic dependencies.
---

A Visit handler test can run the real HttpApi handler and supply a stub Visit
service with Layer.mock, or exercise the real Visit service with a test database.
