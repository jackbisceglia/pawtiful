# Model Events as a Discriminated Union with Server-Managed Implicit Events

We model `Event` as a discriminated union (`_tag` + `details`) rather than a flat table with nullable host/title columns, and treat spontaneous park visits as server-managed *implicit* `Event`s created and cleaned up atomically via the `Visit` lifecycle. This avoids fuzzy time-overlap grouping heuristics in code, eliminates ownership edge cases when the first visitor cancels, and lets *explicit* hosted `Event`s (such as birthday parties) be added later as a separate union variant without nullable fields.

## Considered Options

- **Visits only (no `Event` entity)**: Eliminates `Event` lifecycle management, but forces grouping of concurrent visitors into ad-hoc business logic and makes future hosted gatherings harder to attach cleanly.
- **Flat `Event` table with nullable `hostUserId` / `title`**: Simpler initial schema, but introduces optional fields that are meaningless for spontaneous visits and blurs ownership rules.
