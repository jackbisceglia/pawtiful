# Pawtiful HTTP API Setup & Specification

Specification for Pawtiful's HTTP API contracts, folder ownership, and `packages/api` handler/runtime wiring.

Related docs:

- [Project Plan](../plan.md) (§3–5)
- [Glossary](../GLOSSARY.md)
- [ADR 0001 — Generic Domain Entity Names](../adr/0001-generic-domain-entities.md)
- [ADR 0002 — Discriminated Union Events & Server-Managed Implicit Events](../adr/0002-discriminated-union-events.md)
- [ADR 0003 — Organize Core Modules into `contract/` and `impl/`](../adr/0003-module-contract-impl-layout.md)
- [Core Entity Plan](./entity-plan.md)

---

## 1. Folder Ownership & Package Boundaries

```text
packages/core/src/modules/
├── <entity>/                    # Domain entities (users, guests, locations, events, visits)
│   ├── contract/                # Declarative domain contracts (schema, errors, service, sql)
│   └── impl/                    # Private codecs, service Layer implementations, and tests
├── auth/
│   └── contract/sql.ts          # Contract-only Better Auth Drizzle tables
└── api/
    └── contract/                # Contract-only, browser-safe HTTP API contracts (zero Drizzle/sql/impl)
        ├── middleware/
        │   ├── no-store.ts      # Public viewer-read no-store (`NoStoreMiddleware`)
        │   └── session.ts       # Authenticated-endpoint 401 + no-store (`SessionMiddleware`)
        ├── health.ts            # HealthGroup (GET /health)
        ├── auth.ts              # AuthGroup (GET/POST /auth/*)
        ├── user.ts              # UserGroup (GET/PATCH/DELETE /user)
        ├── guests.ts            # GuestsGroup (GET/POST /guests, PATCH/DELETE /guests/:guestId)
        ├── locations.ts         # LocationsGroup (GET /locations, /:locationId, /:locationId/events; GET /locations/saved, PUT/DELETE /:locationId/saved)
        ├── visits.ts            # VisitsGroup (GET/POST /visits, GET/PATCH/DELETE /visits/:visitId)
        ├── index.ts             # Assembled `Api`
        └── __tests__/           # Contract schema, route-table, and HTTP encoding tests

packages/api/src/
├── auth/
│   ├── auth.ts                  # Execution-memoized Better Auth service bound to Drizzle tables
│   ├── config.ts                # AuthConfig (AUTH_SECRET)
│   └── __tests__/signup.test.ts # PGlite Better Auth signup integration tests
├── lib/
│   ├── errors.ts                # Infrastructure error logging -> 500 InternalServerError
│   └── session.ts               # Required/optional session helpers (Better Auth session -> UserId, 401/500 mapping)
├── middleware/
│   ├── no-store.ts              # NoStoreMiddleware pre-response cache-control: no-store
│   └── session.ts               # SessionMiddleware -> 401 + no-store
├── handlers/
│   ├── health.ts                # HealthGroupLayer
│   ├── auth.ts                  # AuthGroupLayer
│   ├── user.ts                  # UserGroupLayer
│   ├── guests.ts                # GuestsGroupLayer
│   ├── locations.ts             # LocationsGroupLayer
│   └── visits.ts                # VisitsGroupLayer
├── index.ts                     # HttpApiLayer (Api + CorsLayer)
├── worker.ts                    # Cloudflare Worker lifecycle & entity/Hyperdrive/Platform wiring
└── __tests__/                   # Handler and HTTP wiring unit tests (Layer.mock / test fakes)
```

### Boundary Rules

- **Contract-only `modules/api/contract/`**: Browser-safe; enforced mechanically by `pawtiful/contract-imports` and `pawtiful/module-structure` (`oxlint`).
- **Entity models and inputs stay with each entity**: Core entity models, `Public*` projections, entity input schemas (`UpdateUserInput`, `CreateGuestInput`, `UpdateGuestInput`, `ScheduleVisitInput`, `JoinEventInput`, `RescheduleVisitInput`), and transport-agnostic domain errors live in `modules/<entity>/contract/`.
- **HTTP-specific concerns stay in `modules/api/contract/`**: Endpoint paths, query/param schemas, mutually exclusive union payloads (`CreateVisitRequest`, `UpdateVisitRequest`), non-empty patch checks, and HTTP status mappings (`HttpApiSchema.status(...)`) live in `modules/api/contract/`.
- **Handlers and auth runtime stay in `packages/api`**: Handlers delegate transactional work to `@pawtiful/core` services without duplicating domain persistence logic.

---

## 2. Endpoint Specification (Prefix: `/api`)

All 6 groups (`21` endpoints) are mounted live in `HttpApiLayer` and wired to entity layers in `ApiWorker`. `SessionMiddleware` adds `401` and `cache-control: no-store` to authenticated endpoints (`user`, `guests`, `visits`, and the saved `locations` endpoints) — covering success, schema-validation `400`, `401`, domain errors, and `500`. `NoStoreMiddleware` separately adds `cache-control: no-store` to the public `GET /api/locations` and `GET /api/locations/:locationId` viewer reads, which optionally resolve the session and fall back to signed-out when the session is missing, expired, or its lookup fails; the public schedule route keeps default caching. Unexpected infrastructure errors (`DatabaseError`, `SchemaError`, `AuthRequestError`) become request defects (`Effect.die`), logged server-side and returned as empty `500` responses by `HttpRouter`. On `/api/user`, a stale session whose `User` row no longer exists (`UserNotFound`) maps to `401`. Accessing another `User`'s private resources (`Guest`, `Visit`) collapses to `404` (`GuestNotFound` / `VisitNotFound`) to prevent ID enumeration.

| Group       | Method & Path                             | Auth                      | Cache       | Request / Params / Query                                                                              | Success                              | Declared Domain / HTTP Errors                                                                                                            | Backing Service Method                                  |
| ----------- | ----------------------------------------- | ------------------------- | ----------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `health`    | `GET /api/health`                         | Public                    | Default     | —                                                                                                     | `200` `{ ok: true, service: "api" }` | —                                                                                                                                        | —                                                       |
| `auth`      | `GET /api/auth/*`                         | Better Auth               | Better Auth | Raw pass-through                                                                                      | Better Auth response                 | —                                                                                                                                        | `Auth.use(c => c.handler(req))`                         |
| `auth`      | `POST /api/auth/*`                        | Better Auth               | Better Auth | Raw pass-through                                                                                      | Better Auth response                 | —                                                                                                                                        | `Auth.use(c => c.handler(req))`                         |
| `user`      | `GET /api/user`                           | Session                   | `no-store`  | —                                                                                                     | `200` `User`                         | `401`                                                                                                                                    | `Users.get(userId)`                                     |
| `user`      | `PATCH /api/user`                         | Session                   | `no-store`  | Body: `UpdateUserRequest` (`{ displayName?, photo? }`, non-empty)                                     | `200` `User`                         | `401`                                                                                                                                    | `Users.update(userId, payload)`                         |
| `user`      | `DELETE /api/user`                        | Session                   | `no-store`  | —                                                                                                     | `204` No Content                     | `401`                                                                                                                                    | `Users.remove(userId)`                                  |
| `guests`    | `GET /api/guests`                         | Session                   | `no-store`  | Query: `{ status?: "active" \| "archived" }` (default `"active"`)                                     | `200` `Guest[]`                      | `401`                                                                                                                                    | `Guests.listActive` / `Guests.listArchived`             |
| `guests`    | `POST /api/guests`                        | Session                   | `no-store`  | Body: `CreateGuestInput` (`{ name, photo }`)                                                          | `201` `Guest`                        | `401`, `409` (`GuestLimitReached`)                                                                                                       | `Guests.create(userId, payload)`                        |
| `guests`    | `PATCH /api/guests/:guestId`              | Session                   | `no-store`  | Params: `{ guestId }`; Body: `UpdateGuestRequest` (non-empty)                                         | `200` `Guest`                        | `401`, `404` (`GuestNotFound`), `409` (`GuestArchived`)                                                                                  | `Guests.update(userId, guestId, payload)`               |
| `guests`    | `DELETE /api/guests/:guestId`             | Session                   | `no-store`  | Params: `{ guestId }`                                                                                 | `200` `Guest`                        | `401`, `404` (`GuestNotFound`)                                                                                                           | `Guests.archive(userId, guestId)`                       |
| `locations` | `GET /api/locations`                      | Public (optional session) | `no-store`  | —                                                                                                     | `200` `LocationWithViewer[]`         | —                                                                                                                                        | `Locations.list(viewerId)`                              |
| `locations` | `GET /api/locations/:locationId`          | Public (optional session) | `no-store`  | Params: `{ locationId }` (12-char `DisplayId`)                                                        | `200` `LocationWithViewer`           | `404` (`LocationNotFound`)                                                                                                               | `Locations.get(locationId, viewerId)`                   |
| `locations` | `GET /api/locations/:locationId/events`   | Public                    | Default     | Params: `{ locationId }`; Query: `{ day?: Day }` (defaults to today at the Location)                  | `200` `EventWithVisits[]`            | `404` (`LocationNotFound`)                                                                                                               | `Locations.getWithSchedule(locationId, day).schedule`   |
| `locations` | `GET /api/locations/saved`                | Session                   | `no-store`  | —                                                                                                     | `200` `Location[]`                   | `401`                                                                                                                                    | `Locations.listSaved(userId)`                           |
| `locations` | `PUT /api/locations/:locationId/saved`    | Session                   | `no-store`  | Params: `{ locationId }` (12-char `DisplayId`)                                                        | `204` No Content                     | `401`, `404` (`LocationNotFound`)                                                                                                        | `Locations.save(userId, locationId)`                    |
| `locations` | `DELETE /api/locations/:locationId/saved` | Session                   | `no-store`  | Params: `{ locationId }` (12-char `DisplayId`)                                                        | `204` No Content                     | `401`                                                                                                                                    | `Locations.unsave(userId, locationId)`                  |
| `visits`    | `GET /api/visits`                         | Session                   | `no-store`  | —                                                                                                     | `200` `VisitWithEvent[]`             | `401`                                                                                                                                    | `Visits.listUpcoming(userId)`                           |
| `visits`    | `GET /api/visits/:visitId`                | Session                   | `no-store`  | Params: `{ visitId }`                                                                                 | `200` `Visit`                        | `401`, `404` (`VisitNotFound`)                                                                                                           | `Visits.get(userId, visitId)`                           |
| `visits`    | `POST /api/visits`                        | Session                   | `no-store`  | Body: `CreateVisitRequest` (`{ locationId, startsAt, guestIds }` **XOR** `{ eventId, guestIds }`)     | `201` `Visit`                        | `401`, `404` (`LocationNotFound` \| `EventNotFound`), `409` (`VisitAlreadyExists`), `422` (`VisitGuestsInvalid` \| `VisitAlreadyPassed`) | `Visits.schedule` or `Visits.joinEvent`                 |
| `visits`    | `PATCH /api/visits/:visitId`              | Session                   | `no-store`  | Params: `{ visitId }`; Body: `UpdateVisitRequest` (`{ guestIds }` **XOR** `{ locationId, startsAt }`) | `200` `Visit`                        | `401`, `404` (`VisitNotFound` \| `LocationNotFound`), `409` (`VisitAlreadyExists`), `422` (`VisitGuestsInvalid` \| `VisitAlreadyPassed`) | `Visits.updateGuests` or `Visits.reschedule`            |
| `visits`    | `DELETE /api/visits/:visitId`             | Session                   | `no-store`  | Params: `{ visitId }`                                                                                 | `204` No Content                     | `401`, `404` (`VisitNotFound`), `422` (`VisitAlreadyPassed`)                                                                             | `Visits.cancel(userId, visitId)`                        |

### Notes & Deferred Routes (Post-MVP)

- Beyond the paths named in `docs/plan.md` §5, the table above also exposes existing core service methods (`GET /api/guests?status=archived`, `GET /api/visits`, `GET /api/visits/:visitId`, transactional `DELETE /api/user`, and the saved Location routes `GET /api/locations/saved`, `PUT /api/locations/:locationId/saved`, and `DELETE /api/locations/:locationId/saved`).
- Malformed `DisplayId` path params return framework `400` responses (with `no-store` on the Location viewer and saved routes); `PUT /api/locations/:locationId/saved` maps a missing Location to `404` and is idempotent, while `DELETE /api/locations/:locationId/saved` is idempotent and returns `204`.
- **Deferred post-MVP:** `POST /api/events` & `GET /api/events/:eventId` (explicit hosted `Event`s), `POST /api/locations` (`Locations.upsert` is seed/admin-only), `GET /api/guests/:guestId` (`GET /api/guests` already returns all active Guests, capped at 10), `POST /api/user` (Better Auth handles `POST /api/auth/sign-up/email`).

### Privacy & Projection Guarantees

- `GET /api/locations` and `GET /api/locations/:locationId` return `LocationWithViewer`: every `Location` field plus `viewer`, which is `null` when signed out and `{ userId, saved }` for the session's own User. Any `viewerId` query parameter is ignored; expired sessions and failed session lookups fall back to signed out. Both routes set `cache-control: no-store`. `GET /api/locations/saved` returns `Location[]` for the session User only and also sets `no-store`.
- `GET /api/locations/:locationId/events` stays public with default caching, has no viewer projection, and returns `EventWithVisits[]` containing `VisitAttendee` (`{ visitId, user: PublicUser, guests: PublicGuest[], createdAt }`). `PublicUser` exposes only `{ id, displayName, photo }` (omitting `email`, `emailVerified`, and timestamps).

---

## 3. Auth & Follow-Up Notes

- **Better Auth Drizzle wiring (`packages/api/src/auth/auth.ts`)**: Bound directly to `usersTable`, `authSessionsTable`, `authAccountsTable`, and `authVerificationsTable`; validates signup profiles via `databaseHooks.user.create.before`; disables `/update-user` and `/delete-user` so profile updates and account deletions run through `Users`.
- **Remaining follow-up (blocked on transactional email service)**: Enable Better Auth's `emailOTP({ disableSignUp: true, storeOTP: "hashed" })` plugin (and add rate limiting) once an email delivery module lands.
- **Atomic `PATCH /api/visits/:visitId`**: Enforces a mutually exclusive union (`{ guestIds }` XOR `{ locationId, startsAt }`) so each request executes one `Visits` service transaction. Combining both in a single request later requires adding a combined transactional method to `Visits`.
