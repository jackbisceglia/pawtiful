---
name: web-service-interface-file
subject: Service interfaces for web services that call an API, including
  generated HTTP clients.
requirement: Declare the service interface in service.ts.
purpose: Give consumers a stable, typed service contract independent of client
  construction and transport configuration.
---
A generated client can use `HttpApiClient.ForApi<typeof Api>` as its service shape.