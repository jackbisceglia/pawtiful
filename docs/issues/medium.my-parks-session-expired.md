# My Parks can ask a signed-out User to sign in while blocking sign-in

## Problem

Sign out in another tab, then return to Home before the one-minute session cache expires. My Parks gets a 401 and asks the User to sign in again. Retry only reloads saved Locations. The profile menu still shows the previous User, and opening sign-in in the app redirects back to Home.

## Where

- `packages/web/src/features/locations/saved-error.component.ts`
- `packages/web/src/features/locations/header.component.ts`
- `packages/web/src/lib/auth/session.query.ts`
- `packages/web/src/App.ts`

## Fix

Recheck the session immediately on `Unauthorized` from a saved Location read or write. Hide private data until the check completes. Let the existing signed-out flow handle private routes and keep public park pages open. Test expiry within the cache window and verify that sign-in becomes available.
