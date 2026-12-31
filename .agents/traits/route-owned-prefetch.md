---
name: route-owned-prefetch
subject: Route-specific prefetching registered by a persistent application shell.
requirement: Define what to prefetch and which query dependencies it needs
  beside the destination route. Have the shell register the route's exported
  prefetch subscription and layer without naming individual page queries.
purpose: Keep knowledge of page data with its route while allowing a pending
  request to survive navigation away from the link.
---
