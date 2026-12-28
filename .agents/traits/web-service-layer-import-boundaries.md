---
name: web-service-layer-import-boundaries
subject: Imports of implementation layers for web services that call an API,
  including generated HTTP clients.
requirement: Import the implementation layer only from application entry points and tests.
purpose: Keep implementation wiring at application and test boundaries rather
  than coupling service consumers to host-specific setup.
---
