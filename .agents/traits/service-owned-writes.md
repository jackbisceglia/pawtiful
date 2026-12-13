---
name: service-owned-writes
subject: Writes performed as part of an operation spanning multiple services.
requirement: Call the service that owns each write to perform that write.
applicability: Applies to cross-service writes that must succeed or fail together.
purpose: Preserve each service's ownership of its persistence operations.
---
