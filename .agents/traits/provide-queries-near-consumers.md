---
name: provide-queries-near-consumers
subject: Effect UI query Layers in applications with browser and server entry points.
requirement: Provide each query Layer on the component that uses it or a common
  ancestor that needs it. Keep shared API client wiring at the application level
  and transport configuration at the host boundary. Adding a page query should
  require no registration or per-query stub in either entry point.
purpose: Keep query dependencies local and let server rendering and the browser
  use the same component tree.
---
