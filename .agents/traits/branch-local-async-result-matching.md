---
name: branch-local-async-result-matching
subject: Effect UI views that match an optional value before distinguishing
  AsyncResult states.
requirement: Nest the AsyncResult builder or matcher in the optional-value
  branch that still needs to distinguish result states.
purpose: Keep state-specific rendering within the branch where those
  distinctions are needed.
---
