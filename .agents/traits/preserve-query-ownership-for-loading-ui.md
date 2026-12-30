---
name: preserve-query-ownership-for-loading-ui
subject: Changes that make controls available before a page-owned query resolves.
requirement: Keep the existing query on the page and pass its result to the
  child. Render persistent controls above the query-state check and keep their
  interaction state local to the child.
purpose: Keep controls usable and focused while data loads without moving the
  page’s data dependency.
---
