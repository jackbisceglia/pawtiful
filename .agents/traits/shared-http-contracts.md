---
name: shared-http-contracts
subject: Pawtiful HTTP endpoints that are part of the Effect HttpApi.
requirement: >
  Define endpoint inputs, responses, and declared errors in the shared contracts
  under packages/core/src/contracts/api. Implement each endpoint in packages/api
  with HttpApiBuilder against that contract, and use the shared contract for typed
  client calls.
purpose: Keep the server and clients on the same runtime-validated contract.
---

See the [health contract](../../packages/core/src/contracts/api/health.ts) and
its [handler](../../packages/api/src/handlers/health.ts).
