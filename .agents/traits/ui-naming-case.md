---
name: ui-naming-case
subject: Names of UI view functions and module-level lookup tables in TypeScript.
requirement: Name functions that return UI elements or element lists
  (components, stories, view helpers) in PascalCase. Name module-level lookup
  tables and records in PascalCase, not SCREAMING_SNAKE_CASE. Name string keys
  that callers pass as identifiers, such as icon names, in camelCase rather than
  kebab-case.
applicability: Functions that return plain values (class strings, labels,
  numbers) keep camelCase. Scalar constants may follow the surrounding package's
  existing convention.
purpose: Make components recognisable at call sites and keep constant tables
  readable without shouting.
---
From the PR #23 review: `avatarTiles` → `AvatarTiles`, `COATS` → `Coats` (like core's `PostgresErrorCode`), `"chevron-down"` → `"chevronDown"`.