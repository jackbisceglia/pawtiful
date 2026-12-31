# Organize Core Modules into `contract/` and `impl/`

Every module under `packages/core/src/modules/<module>/` may contain only two top-level directories: `contract/` and (optionally) `impl/`.

- **`contract/`** holds strictly declarative public module contracts (zero executable business logic or row-mapping functions):
  - `schema.ts` — pure Effect domain schemas (browser-safe; never imports `sql.ts` or `drizzle-orm`).
  - `schedule.ts` and new `<name>.projection.ts` files — browser-safe schemas that compose public contracts. Keep `LocationWithSchedule` separate from the base Location schema so Visit schemas can depend on Location without creating a cycle.
  - `errors.ts` — pure Effect `Schema.TaggedError` definitions (browser-safe).
  - `service.ts` — `Context.Service` interface tag (depends only on `schema.ts`, `errors.ts`, and lib error types).
  - `sql.ts` — pure Drizzle table DDL (`*Table` definitions only; zero Effect runtime decode/encode code).
- **`impl/`** is optional and strictly private to the module. It holds all executable code:
  - `row.ts` — validated `fromRow` / `toInsert` SQL-to-domain codecs (`Schema.decodeEffect` / `Schema.encodeEffect`).
  - `layer.ts` — `Layer` implementation of `contract/service.ts` (business logic & transactions).
  - `__tests__/` — unit and integration tests.
  Modules whose runtime lives outside `@pawtiful/core` (such as `modules/api` and `modules/auth`, whose runtime lives in `packages/api`) are contract-only.

## Considered Options

- **Flat module directories (`schema.ts`, `sql.ts`, `service.ts` side-by-side)**: Simpler at small scale, but blurs the boundary between portable contracts and server-only implementation and makes lint-enforcing imports harder.
- **Colocating `fromRow`/`toInsert` in `contract/sql.ts`**: Keeps column + mapper edits in one file, but mixes executable Effect code into `contract/` and couples Drizzle table definitions to Effect schemas.
- **Separate workspace packages per layer (`packages/domain`, `packages/database`, `packages/server`)**: Enforces hard package boundaries, but splits every domain entity edit across multiple packages.

## Consequences

- `oxlint` can mechanically enforce:
  1. Only `contract/` and (optionally) `impl/` at the top level of each module.
  2. `schema.ts`, `errors.ts`, `service.ts`, `sql.ts` only under `contract/`; `row.ts` and `layer.ts` only under `impl/`.
  3. No cross-module imports into another module's `impl/` (except top-level app/test layer composition).
  4. `**/contract/schema.ts`, `**/contract/errors.ts`, `**/contract/variants/**`, and `**/modules/api/contract/**` cannot import `drizzle-orm*`, `*/sql*`, or `*/impl/*`. The same restrictions apply to runtime imports and re-exports in projections. Type-only declarations still respect module privacy.
- `contract/` stays 100% declarative while `impl/` owns all runtime codecs and business logic.
