# A failed Locations refetch replaces already-loaded data with an error

## Problem

`LocationListQuery` (`staleTime: "1 minute"`) refetches in the background after 1 minute on mount, focus, or reconnect. If that refetch fails, `AsyncResult` becomes a `Failure` carrying `previousSuccess`, but `.onError(...)` in `@parks/page.ts` and `@parks/[id]/page.ts` matches it and replaces already-loaded park data with the error screen.

## Where

- `packages/web/src/routes/(app)/@parks/page.ts`
- `packages/web/src/routes/(app)/@parks/[id]/page.ts`
- `packages/web/src/lib/locations/list.query.ts`

## Fix

Render from `AsyncResult.value(h.queries.locations)` when `Some`, falling back to the error or loading state only when there is no prior value. Add a regression test for a failed stale refetch.
