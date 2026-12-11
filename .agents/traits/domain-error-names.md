---
name: domain-error-names
subject: Tagged domain errors declared by core entity modules.
requirement: Name each error and its tag with the canonical entity name followed by the condition, omitting the Error suffix.
purpose: Make error tags readable at service call sites and HTTP boundaries.
---

`GuestArchived`, `LocationNotFound`, and `VisitAlreadyExists` describe
domain conditions. Infrastructure errors such as `DatabaseReadError` keep
their suffix.
