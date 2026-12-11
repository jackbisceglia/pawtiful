---
name: companion-types-before-values
subject: TypeScript declarations with a companion type alias for a runtime value.
requirement: Place the companion type alias immediately before the runtime value declaration.
purpose: Put the type and its runtime representation together in a predictable order.
---

```ts
export type UserId = typeof UserId.Type;
export const UserId = Id.SchemaBranded("UserId");
```
