---
name: prefer-effect-data-operations
subject: Collection, string, number, predicate and other non-dispatch data
  operations in Effect-based TypeScript.
requirement: Prefer the corresponding Effect module when it directly expresses
  an operation with the same semantics as native JavaScript.
applicability: Native code is allowed where the Effect alternative would change
  evaluation, lose type narrowing or require extra conversions.
purpose: Maintain a consistent vocabulary for data operations across Effect code.
---
For example, prefer Effect’s Array.filter over an equivalent native .filter call.