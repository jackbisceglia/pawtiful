---
name: render-query-branches-directly
subject: Views that combine persistent controls with query-dependent content.
requirement: Return renderable content directly from each query branch. Keep
  elements used only by one branch, such as a count beside a nonempty list, in
  that branch. Avoid intermediate records with placeholder fields when the
  caller only renders the elements together.
purpose: Keep the parent view simple and each state’s UI visible in one place.
---
