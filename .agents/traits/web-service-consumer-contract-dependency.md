---
name: web-service-consumer-contract-dependency
subject: Consumers of web services that call an API, including generated HTTP clients.
requirement: Keep consumers dependent on the service contract rather than its
  implementation.
purpose: Let consumers use the same typed service across hosts without depending
  on client construction or transport configuration.
---
