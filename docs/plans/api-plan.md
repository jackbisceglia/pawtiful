# HTTP API plan

Specification for the Pawtiful HTTP API served by `packages/api` under `/api`. Product behavior comes from [plan.md](../plan.md) §3–5; the entity contracts and services in `packages/core/src/modules/*` are authoritative for domain rules.

## Folder ownership

| Concern                                                                                                                   | Location                                                                   |
| ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Shared, browser-safe `HttpApi` contract (groups, endpoints, payload/query schemas, HTTP statuses, session middleware tag) | `packages/core/src/modules/api/contract/` (contract-only module, ADR 0003) |
| Domain schemas, inputs and errors reused by the contract                                                                  | `packages/core/src/modules/<entity>/contract/{schema,errors}.ts`           |
| Endpoint handlers                                                                                                         | `packages/api/src/handlers/`                                               |
| Better Auth runtime and the session middleware implementation                                                             | `packages/api/src/auth/`                                                   |
| HTTP layer composition (CORS, `no-store`, handlers, middleware)                                                           | `packages/api/src/index.ts`                                                |
| Domain service wiring for the Worker                                                                                      | `packages/api/src/services.ts`                                             |

The contract imports only `effect`, domain `schema.ts` / `errors.ts` files and other contract files. Clients import `@pawtiful/core/modules/api/contract/api`.

## Cross-cutting rules

- **Identity:** the `Session` middleware reads the Better Auth session from the request cookies and provides `CurrentUser` (`{ id: UserId }`). Handlers never accept a User ID from the request.
- **401:** declared once on `Session`. Returned when there is no session, or when the current User no longer exists (`UserNotFound` from `Users`).
- **Statuses:** `201` for creation, `204` for account removal and Visit cancellation, `200` for other successes. Domain errors map to `404` (missing or another User's resource), `409` (conflict), `422` (invalid Visit Guests or past Visits). Malformed params, queries and bodies return `400`. Request bodies are decoded strictly: unknown keys are rejected.
- **Unexpected failures:** database, decoding and Better Auth failures become defects. The Worker returns an empty `500` and logs the cause.
- **Caching:** every `/api` response, errors included, carries `Cache-Control: no-store`.
- **CORS:** credentialed CORS for the Web origin, unchanged.
- **Public data:** public endpoints return `Location`, `EventWithVisits` and its `VisitAttendee` projections (`PublicUser`, `PublicGuest`) only.

## Endpoints

| Method & path                                   | Auth    | Request                                                                                                     | Success                                              | Errors                                                                                                                        |
| ----------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                   | —       | —                                                                                                           | `200 HealthResponse`                                 | —                                                                                                                             |
| `GET /auth/*`, `POST /auth/*`                   | —       | forwarded verbatim to Better Auth (cookies, body, headers)                                                  | Better Auth response (headers and cookies preserved) | Better Auth response                                                                                                          |
| `GET /user`                                     | session | —                                                                                                           | `200 User`                                           | 401                                                                                                                           |
| `PATCH /user`                                   | session | `UpdateUserPayload` (`displayName?`, `photo?` nullable; at least one)                                       | `200 User`                                           | 400, 401                                                                                                                      |
| `DELETE /user`                                  | session | —                                                                                                           | `204`                                                | 401                                                                                                                           |
| `GET /guests?status=active\|archived`           | session | `status` defaults to `active`                                                                               | `200 Guest[]`                                        | 400, 401                                                                                                                      |
| `POST /guests`                                  | session | `CreateGuestInput` (`name`, `photo`)                                                                        | `201 Guest`                                          | 400, 401, 409 `GuestLimitReached`                                                                                             |
| `PATCH /guests/:guestId`                        | session | `UpdateGuestPayload` (`name?`, `photo?`; at least one)                                                      | `200 Guest`                                          | 400, 401, 404 `GuestNotFound`, 409 `GuestArchived`                                                                            |
| `DELETE /guests/:guestId`                       | session | —                                                                                                           | `200 Guest` (archived)                               | 400, 401, 404 `GuestNotFound`                                                                                                 |
| `GET /locations`                                | —       | —                                                                                                           | `200 Location[]`                                     | —                                                                                                                             |
| `GET /locations/:locationId`                    | —       | —                                                                                                           | `200 Location`                                       | 400, 404 `LocationNotFound`                                                                                                   |
| `GET /locations/:locationId/events?from=…&to=…` | —       | `EventTimeRange` (ISO instants, `from < to`, ≤ 31 days, `[from, to)`)                                       | `200 EventWithVisits[]`                              | 400, 404 `LocationNotFound`                                                                                                   |
| `GET /visits`                                   | session | —                                                                                                           | `200 VisitWithEvent[]` (current slot onward)         | 401                                                                                                                           |
| `GET /visits/:visitId`                          | session | —                                                                                                           | `200 Visit`                                          | 400, 401, 404 `VisitNotFound`                                                                                                 |
| `POST /visits`                                  | session | `ScheduleVisitInput` (`locationId`, `startsAt`, `guestIds`) **or** `JoinEventInput` (`eventId`, `guestIds`) | `201 Visit`                                          | 400, 401, 404 `LocationNotFound` / `EventNotFound`, 409 `VisitAlreadyExists`, 422 `VisitGuestsInvalid` / `VisitAlreadyPassed` |
| `PATCH /visits/:visitId`                        | session | `{ guestIds }` **or** `RescheduleVisitInput` (`locationId`, `startsAt`)                                     | `200 Visit`                                          | 400, 401, 404 `VisitNotFound` / `LocationNotFound`, 409 `VisitAlreadyExists`, 422 `VisitGuestsInvalid` / `VisitAlreadyPassed` |
| `DELETE /visits/:visitId`                       | session | —                                                                                                           | `204`                                                | 400, 401, 404 `VisitNotFound`, 422 `VisitAlreadyPassed`                                                                       |

`startsAt` must fall on a 15-minute boundary. `guestIds` holds 1–10 unique Guest IDs. A body that mixes both Visit operations, or neither, is rejected with `400`.

## Out of scope

Explicit Event management (`POST /events`), administrative routes, a Guest detail route, Email OTP delivery, Location creation.

## Discrepancies and deferrals

- **Email OTP:** plan §3 lists OTP sign-in. The Better Auth `emailOTP` plugin is not configured, because delivery is deferred. Password signup and sign-in work through `/auth/*`.
- **Stale User on non-profile routes:** only `Users` reports a missing User. If an account is deleted while one of its requests is still running, `POST /guests` can fail with a foreign-key `500`. Other routes return an empty list or `422`. Better Auth deletes sessions with the User, so later requests return `401`.
- **Schedule response shape:** plan §5 describes "Events and their Visits"; the endpoint returns `EventWithVisits[]` without repeating the Location.
- **`GET /visits/:visitId`** returns the `Visit` without Event details, matching `Visits.get`. `GET /visits` includes Event and Location.
- **Public caching:** public reads are also `no-store`. Add a cache policy for public reads later if needed.
- **Account deletion cookie:** `DELETE /user` removes sessions server-side and leaves the browser's stale session cookie, which then yields `401`.
- **Visit/Guest atomicity:** see [high.visit-guest-atomicity.md](../issues/high.visit-guest-atomicity.md); the HTTP layer inherits those service behaviors.
