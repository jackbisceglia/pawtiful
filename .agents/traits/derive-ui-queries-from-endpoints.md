---
name: derive-ui-queries-from-endpoints
subject: UI queries and commands backed by one endpoint in a typed API contract.
requirement: Use the framework’s endpoint integration to derive arguments,
  success and error schemas, and request wiring when it supports the required
  behavior. If a custom fetcher is necessary, reuse the endpoint’s schemas
  wherever the values have the same shape.
purpose: Keep the UI synchronized with the endpoint and make local policies such
  as caching or server rendering easy to spot.
---
In Effect UI, UiHttpApi.QueryService and UiHttpApi.CommandService generate the layer. UiHttpApi.schemas supplies the schemas for a custom service.