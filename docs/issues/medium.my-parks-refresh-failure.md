# A failed background refresh hides previously loaded parks

## Problem

Load My Parks on Home, switch tabs, then return while `GET /api/locations/saved` returns 503. An error replaces the whole list even though the query still holds the previous result. The same failure hides saved markers in Find Parks and the star on the park page.

## Where

- `packages/web/src/features/locations/list.component.ts`
- `packages/web/src/features/locations/header.component.ts`
- `packages/web/src/features/locations/saved-error.component.ts`
- `packages/web/src/ui/MatchQueryState.ts`

## Fix

For a transient refresh failure, keep the same User’s last successful list visible with one inline retry notice. Keep the star disabled if a write left membership uncertain. Show the full error on first load when there is no previous result. Hide private data on a 401 or a session change. Test a failed refresh followed by a successful retry and verify that signing out clears the list.
