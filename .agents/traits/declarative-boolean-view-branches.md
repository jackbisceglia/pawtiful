---
name: declarative-boolean-view-branches
subject: Effect UI render functions that select between two views using a boolean flag.
requirement: Use Boolean.match or another declarative Effect matcher at the
  point of rendering to select between views. Avoid normalizing a flag with a
  separate equality check and then branching with a ternary.
applicability: Applies to boolean-based view selection even when there are only
  two rendering paths.
purpose: Keep the condition and both rendering paths together so the UI states
  are easy to review.
---
