---
name: shared-http-contracts
subject: Pawtiful HTTP endpoints that are part of the Effect HttpApi.
requirement: >
  Define endpoint inputs, responses, and declared errors in the shared contracts
  under packages/core/src/modules/api/contract. Keep reusable entity schemas,
  public projections, and generic CRUD inputs in the entity's contract/schema.ts.
  Implement each endpoint in packages/api with HttpApiBuilder against the
  shared contract, and use the same contract for typed client calls.
purpose: Keep the server and clients on the same runtime-validated contract.
---

A schedule endpoint can reuse `EventWithVisits` from the Visit contract and
define its own request parameters in the API contract.
