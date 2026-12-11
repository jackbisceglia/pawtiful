---
name: effect-test-dependency-layers
subject: Tests that need to control dependencies of a service or handler.
requirement: >
  Exercise the production behavior through its normal entry point. Supply
  test substitutes at the dependency boundaries the production code uses.
purpose: Exercise production behavior through its real entry point with deterministic dependencies.
---

A Visit handler test can run the real HttpApi handler and supply a stub Visit
service with `Layer.mock`. A Visit service test can run the real service with
a test database.
