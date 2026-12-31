---
name: exhaustive-effect-variant-dispatch
subject: Dispatch on literal unions or tagged variants in Effect-based TypeScript.
requirement: Use exhaustive Match instead of ternaries, switches or if chains,
  even with two cases, explicitly covering each variant rather than using a
  fallback.
applicability: Applies to variant dispatch rather than specialized operations on
  Effect abstractions such as Option matching or tagged-failure recovery.
  Boolean-based selection between views in Effect UI render functions is
  governed by the declarative boolean view branching rule instead. Simple guard
  clauses are allowed, as is native code where an alternative would change
  evaluation, lose type narrowing or require extra conversions.
purpose: Make case coverage explicit and prevent future variants from being
  silently treated as existing ones.
---
For an active-or-archived status, match both values explicitly rather than falling back to active. An early return for a missing request header can remain a simple guard clause.