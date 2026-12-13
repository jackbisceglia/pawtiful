---
name: named-index-and-check-prefixes
subject: Local constants for database indexes and check constraints.
requirement: When extracting an index or check into a named constant, prefix the
  name with index or check followed by its purpose in PascalCase, such as
  indexScheduleByLocation or checkQuarterHourStart.
applicability: Applies to TypeScript identifiers. Database object names retain
  their SQL naming convention.
purpose: Make the declaration kind and intent visible where the table returns
  its constraints.
---
