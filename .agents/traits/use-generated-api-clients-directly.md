---
name: use-generated-api-clients-directly
subject: Endpoint access by queries and commands backed by a generated, typed
  HTTP client.
requirement: Call typed endpoints directly through the generated client's
  service contract. Introduce an additional service for an endpoint group only
  when it owns distinct behavior, such as session management or coordination
  across calls.
applicability: When queries or commands are backed by a generated, typed HTTP client.
purpose: Keep the API contract as the source of endpoint types and avoid
  duplicating it in forwarding services.
---
Separating the generated client's service contract from its implementation layer does not require an additional endpoint-forwarding service. A generated client can use `HttpApiClient.ForApi<typeof Api>` as its service shape.