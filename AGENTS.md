# AGENTS.md

`pawtiful` is a location-based visit-coordination app—starting with dog parks in Brookline, MA—that lets **Users** schedule **Visits** with their **Guests** to a **Location** and see who else is attending an **Event**.

## Domain terminology

Always use canonical terms from [docs/GLOSSARY.md](./docs/GLOSSARY.md) and [docs/adr/0001-generic-domain-entities.md](./docs/adr/0001-generic-domain-entities.md):

- `User`, `Guest`, `Location`, `Event`, `Visit`

## Packages

- `infra`: Alchemy infrastructure package (`@pawtiful/infra`) declaring cloud resources, staged domains, and Worker/Web contracts.
- `packages/core`: Effect-first domain models, API contracts, and Drizzle/PostgreSQL persistence.
- `packages/api`: Cloudflare Worker HTTP API implementing `@pawtiful/infra`'s `Api` contract via Effect + PlanetScale.
- `packages/web`: Effect UI (`effect/ui`, `effect/ui/html`, `effect/ui/kit`) web frontend deployed via Vite + Alchemy Cloudflare Website using the `@pawtiful/infra/web` declaration.

## Working agreements

- Current source, tests, manifests, and the active diff are authoritative.
- `docs/plan.md` defines intended product behavior and MVP scope; `docs/GLOSSARY.md` defines canonical terminology; `docs/adr/` records architectural decisions; `docs/issues/` tracks deferred issues.
- Use nearby current code before inventing a pattern.
- Keep changes scoped and preserve unrelated tracked and untracked work.
- Run relevant tests while editing.
- Run heavy validation commands (tests, lint, typecheck, build) sequentially.
- Run `pnpm lint`, `pnpm typecheck`, and `pnpm build` before declaring implementation work complete.
