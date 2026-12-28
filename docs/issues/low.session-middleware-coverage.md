# New private endpoints can miss session middleware

## Problem

Effect applies group middleware only to endpoints already added. A private endpoint added after `.middleware(SessionMiddleware)` can lose its declared `401` and `Cache-Control: no-store` even if the handler still checks the session. The route inventory checks these statuses for only a few endpoints.

## Where

- `packages/core/src/modules/api/contract/locations.ts` (mixed public and private routes)
- `packages/core/src/modules/api/contract/user.ts`, `packages/core/src/modules/api/contract/guests.ts`, `packages/core/src/modules/api/contract/visits.ts` (private groups)
- `packages/core/src/modules/api/contract/__tests__/api.test.ts`
- `packages/api/src/__tests__/index.test.ts`

## Fix

Use the Locations pattern for every mixed group. Add private endpoints together, apply `SessionMiddleware` once, then add public endpoints. User, Guest and Visit already apply it once at the end of each private group.

Extend the route inventory to check which endpoints declare `401`. Verify that valid anonymous requests to private routes return `401` with `no-store` and public Location reads skip session lookup. Keep authentication in the handlers.
