---
name: declarative-view-branching
subject: Effect UI views that branch on a variant such as a route and an
  asynchronous result.
requirement: Use Match or a schema matcher to select the variant and handle
  asynchronous states inside the branch that needs them. Avoid imperative guards
  that test those states before entering a declarative matcher.
purpose: Keep each rendering path readable in one place and unrelated branches
  independent.
---
