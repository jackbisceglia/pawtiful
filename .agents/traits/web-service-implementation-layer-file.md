---
name: web-service-implementation-layer-file
subject: Implementations of web services that call an API, including generated
  HTTP clients.
requirement: Build the service implementation in layer.ts, keeping
  generated-client construction and its HTTP dependencies there.
purpose: Isolate client construction and HTTP dependencies from the service
  contract so the service can be used across hosts.
---
For a generated client, keep `HttpApiClient.make(Api)` in `layer.ts` with its HTTP dependencies.