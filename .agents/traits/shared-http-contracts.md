---
name: shared-http-contracts
subject: HTTP endpoints and the server and client code that implements or calls them.
requirement: >
  Use a single runtime-validated contract for endpoint inputs, responses, and
  declared errors. Use that contract for the server handler and any typed
  clients that call the endpoint.
purpose: Keep the server and clients on the same runtime-validated contract.
---

The `HealthApi` contract declares the health response shape and the handler
implements that endpoint through `HttpApiBuilder`. A schedule endpoint
can reuse the domain's public `EventWithVisits` schema in the same way.
