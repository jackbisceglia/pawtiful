---
name: named-effect-operations
subject: Public Effect service operations implemented in Pawtiful.
requirement: >
  Give the operation a stable trace name in the form Service.operation.
  Use Effect.fn for methods and Effect.withSpan for members exposed as Effect values.
purpose: Make an operation recognizable in traces and error reports across callers.
---

The [Id service](../../packages/core/src/lib/id/service.ts) exposes
`Id.generate` as a reusable Effect value and
`Id.makeFromBrandedSchema` as a method.
