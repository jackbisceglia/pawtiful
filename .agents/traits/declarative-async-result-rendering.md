---
name: declarative-async-result-rendering
subject: Rendering AsyncResult states in Effect UI views.
requirement: Prefer named handlers with AsyncResult.builder or AsyncResult.match
  over ternaries that test result states.
purpose: Keep rendering declarative and make each state easy to identify.
---
Views that should surface every failure can use AsyncResult.builder directly.