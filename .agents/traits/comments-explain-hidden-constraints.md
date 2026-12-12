---
name: comments-explain-hidden-constraints
subject: Inline comments and JSDoc in implementation and test code.
requirement: Keep comments only when they explain a constraint or rationale a
  reader cannot infer from the surrounding code, or document a deliberate
  workaround agreed on during review. Use a single inline line or a short JSDoc
  of at most three lines. Remove narration, restatements and review history.
applicability: Exclude public API documentation and required tooling or license directives.
purpose: Keep reviews focused on the code while preserving reasons a future edit
  could accidentally invalidate.
---
