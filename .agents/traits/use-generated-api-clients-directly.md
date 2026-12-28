---
name: use-generated-api-clients-directly
subject: Queries and commands backed by a generated, typed HTTP client.
requirement: Provide one shared client per API, centralize its transport
  configuration, and call typed endpoints directly from queries and commands.
  Introduce a separate service for an endpoint group only when it owns distinct
  behavior such as session management or coordination across calls.
purpose: Keep the API contract as the source of endpoint types and avoid
  duplicating it in forwarding services.
---
