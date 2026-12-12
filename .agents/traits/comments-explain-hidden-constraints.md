---
name: comments-explain-hidden-constraints
subject: Inline comments and JSDoc in source code, including contracts, schemas,
  services and tests.
requirement: Keep comments only when they explain constraints, consequences or
  rationale readers cannot infer from the surrounding code, or document a
  deliberate workaround agreed on during review. Remove narration, review
  history and restatements, including restatements of names, signatures,
  validators or queries.
applicability: Includes exported declarations and public API documentation
  expressed as inline comments or JSDoc. Excludes required tooling and license
  directives.
purpose: Keep reviews focused on the code while preserving reasons a future edit
  could accidentally invalidate.
---
