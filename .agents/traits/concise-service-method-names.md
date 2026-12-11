---
name: concise-service-method-names
subject: Method names on core entity service contracts.
requirement: >
  Name the operation for the behavior it provides and omit entity or ownership
  qualifiers already clear from the service name and parameters.
purpose: Keep service call sites readable without losing distinctions between operations.
---

`Guests.listActive(userId)` and `Visits.listUpcoming(userId)` communicate
the operation and owner without a `ForUser` suffix.
