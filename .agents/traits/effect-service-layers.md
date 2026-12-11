---
name: effect-service-layers
subject: Effect services with implementations that depend on other services or resources.
requirement: >
  Define the service with Context.Service and acquire its dependencies in a
  Layer. In core entity modules, declare the tag in contract/service.ts and
  build its implementation in impl/layer.ts. Supply the implementation layer
  where the application or test is assembled.
purpose: Keep dependency lifetimes visible and let tests substitute services through the same interface.
---

For example, the [Id service](../../packages/core/src/lib/id/service.ts) takes
its random source from the Effect context. The
[API Worker](../../packages/api/src/worker.ts) chooses the runtime implementation.
