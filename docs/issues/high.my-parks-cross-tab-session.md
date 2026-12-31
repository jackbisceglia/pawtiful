# Switching accounts in another tab can change the wrong User’s saved parks

## Problem

Open a park as User A. In another tab, sign out and sign in as User B, who has saved that park. Return to the first tab within a minute. The profile still shows A, but My Parks refreshes with B’s session cookie. Clicking the filled star removes the park from B’s list.

The session stays fresh for a minute while saved Locations refresh as soon as the tab becomes visible. Both requests can succeed, so handling a 401 alone misses this case.

## Where

- `packages/web/src/lib/auth/layer.ts`
- `packages/web/src/lib/auth/session.query.ts`
- `packages/web/src/lib/locations/saved.query.ts`
- `packages/web/src/features/locations/saved-updates.component.ts`
- `packages/web/src/App.ts`

## Fix

Notify other tabs on sign-in and sign-out. Hide private data and pause writes until the tab confirms the current User. Discard responses from the previous session. Keep the server session authoritative. Test switching between two Users within the cache window and verify that a stale tab cannot change the other User’s saved Locations.
