---
name: declarative-async-result-rendering
subject: Rendering AsyncResult states in Effect UI views.
requirement: Prefer AsyncResult.builder with named handlers over ternaries that
  test result states. When a view matches an optional value first, nest the
  builder in the branch that still needs to distinguish result states.
purpose: Keep the rendering logic declarative and make each state easy to identify.
---
For a view that keeps previous data on refresh failure, match AsyncResult.value with Option.match and use AsyncResult.builder(result).onError(...).orElse(...) inside onNone.