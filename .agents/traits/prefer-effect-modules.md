---
name: prefer-effect-modules
subject: Branching and data operations in Effect-based TypeScript.
requirement: Prefer the corresponding Effect module when it directly expresses
  an operation with the same semantics as native JavaScript. Use exhaustive
  Match for dispatch on literal unions or tagged variants, even with two cases,
  instead of ternaries, switches or if chains. Prefer specialized operations
  such as Option.match for an Option and Effect.catchTag for tagged failures.
  Apply the same preference to collection, string, number and predicate
  operations. Allow simple guard clauses and native code where an alternative
  would change evaluation, lose type narrowing or require extra conversions.
purpose: Make case coverage explicit and use a consistent vocabulary for
  operations across Effect code.
---
For a status of active or archived, match both values explicitly. A fallback to active would silently accept a future status. For a collection, prefer Effect’s Array.filter over the equivalent native .filter call. An early return for a missing request header can stay a guard.