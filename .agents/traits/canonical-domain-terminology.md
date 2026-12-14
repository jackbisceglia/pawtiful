---
name: canonical-domain-terminology
subject: Functions, types and variables that represent domain concepts.
requirement: Name functions, types, and variables using established domain
  terminology. When an existing domain concept describes a value, reuse its name
  instead of introducing a synonym based on where or how the value is used.
purpose: Let readers recognize the same domain concept across modules and use cases.
---
Use the glossary in docs/GLOSSARY.md. For example, use `Location` for a park and `fromRowWithVisits` for a decoder of `EventWithVisitsRow` used in a schedule. Use `Visit` for an attendance record. A distinct public projection such as `VisitAttendee` can have its own name.