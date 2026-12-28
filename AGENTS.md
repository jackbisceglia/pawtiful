# AGENTS.md

`pawtiful` is a location-based visit-coordination app—starting with dog parks in Brookline, MA—that lets **Users** schedule **Visits** with their **Guests** to a **Location** and see who else is attending an **Event**.

## Domain terminology

Always use canonical terms from [docs/GLOSSARY.md](./docs/GLOSSARY.md) and [docs/adr/0001-generic-domain-entities.md](./docs/adr/0001-generic-domain-entities.md):

- `User`, `Guest`, `Location`, `Event`, `Visit`

## Packages

- `infra`: Alchemy infrastructure package (`@pawtiful/infra`) declaring cloud resources, staged domains, and Worker/Web contracts.
- `packages/core`: Effect-first domain models, API contracts, and Drizzle/PostgreSQL persistence.
- `packages/catalog`: Git-managed Location catalog, schemas, and transactional database sync (`@pawtiful/catalog`).
- `packages/api`: Cloudflare Worker HTTP API via Alchemy + Effect + PlanetScale.
- `packages/web`: Effect UI (`effect/ui`, `effect/ui/html`, `effect/ui/kit`) web frontend deployed via Vite + Alchemy Cloudflare Website.

## Web structure

`App.ts` maps each route to its page and draws the sign-in dialog over it. `routes/index.ts` holds only URLs, in three groups. App routes share `Layout`. Only private pages wait for the session behind a splash. Park pages load immediately and add account controls and personal Visit indicators once the session is known. Public routes draw at once. Dev routes are only registered in development, so production answers them with a 404. A URL that matches no route is a real 404. An app page whose URL names something that doesn’t exist says so itself, as `(app)/@parks/[id]/page.ts` does, and the response is still a 200. `(dev)/page.ts` maps each dev route to its page. Under `routes/`, a folder that is part of the URL starts with `@`, and a dynamic one is in brackets: `/parks/:id` is `(app)/@parks/[id]/page.ts`. A group in parentheses isn't part of the URL: `(app)` pages share `(app)/layout.ts`, `(marketing)` and `(print)` pages don't. Any other folder or file belongs to the page or layout beside it, such as `(marketing)/landing/demo/`, and is neither a feature nor shared. A `page.ts` composes features. `features/<feature>/` holds what people do in the app (sign in, find a park, plan a visit), flat, with its CSS. `lib/<thing>/` holds services, data and rules. It never draws, except `lib/layout/`: the navbar and page header that frame every app page. `ui/` is the design system.

A component starts in the feature or route that uses it, and moves to `ui/` when a second one needs it. Storybook doesn't count.

Imports go `App -> routes -> features -> lib, ui`. Features don't import each other; the route composes them. Features and `lib/layout/` may also import the URLs in `routes/index.ts`.

One per folder: name the file after its role (`page.ts`, `service.ts`, `layer.ts`, `schema.ts`, `errors.ts`, `index.css`). Many per folder: name it after the thing plus a suffix: `.component.ts` (anything that draws), `.query.ts` (server data and how to read it), `.command.ts`. The file name leaves out what the folder already says: `features/auth/dialog.component.ts`, not `auth-dialog.component.ts`. Exports keep their full name and capitals: `AuthDialog`.

Messages are named noun first: `RouteChanged`, `EmailChanged`, `SignOutFailed`.

A component file reads: messages, commands, view pieces, component. A command stays in its component's file until a second component needs it.

State goes down as props and arguments; messages and events come up. `App` owns what every page shares: the route, the session and sign-out. A redirect answers a message (`RouteChanged`, `UserSignedIn`, `UserSignedOut`) in `App`'s `update`, never a view. Each app page takes the session, an `Option<User>`, and a private page draws nothing without a `User`. Look something up again further down only when passing it would cross components that don't use it.

Server data lives in a query's result, never in a Model. A command that changes it writes the new value into the query. Errors stay typed up to the view, which matches the result.

Anything that calls an API is a service: `service.ts` says what it does, `layer.ts` how. Only entry points (`main.ts`, `entry.server.ts`) and tests import a `layer.ts`.

## Working agreements

- Current source, tests, manifests, and the active diff are authoritative.
- `docs/plan.md` defines intended product behavior and MVP scope; `docs/GLOSSARY.md` defines canonical terminology; `docs/adr/` records architectural decisions; `docs/issues/` tracks deferred issues.
- Use nearby current code before inventing a pattern.
- Keep changes scoped and preserve unrelated tracked and untracked work.
- Run relevant tests while editing.
- Run heavy validation commands (tests, lint, typecheck, build) sequentially.
- Run `pnpm lint`, `pnpm typecheck`, and `pnpm build` before declaring implementation work complete.
