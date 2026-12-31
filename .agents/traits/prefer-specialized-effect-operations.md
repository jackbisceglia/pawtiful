---
name: prefer-specialized-effect-operations
subject: Operations on Effect abstractions with a specialized operation that
  directly expresses the intended semantics.
requirement: Prefer the specialized Effect operation over a generic or native
  alternative with the same semantics.
applicability: Native code is allowed where an alternative would change
  evaluation, lose type narrowing or require extra conversions. Boolean-based
  view selection in Effect UI render functions is governed by the declarative
  boolean view branching rule instead.
purpose: Maintain a consistent vocabulary that directly communicates the
  abstraction being handled.
---
Examples include Option.match for an Option and Effect.catchTag for tagged failures.