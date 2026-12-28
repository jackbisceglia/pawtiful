# Unknown auth paths create rate limit counters

## Problem

Better Auth 1.7.29 counts HTTPS requests before matching routes. Distinct paths under `/api/auth/*` can leave rows even when the response is 404. New counters don't trigger cleanup. Better Auth prunes old rows when a request reuses an expired counter.

## Where

- `packages/api/src/auth/auth.ts` — Better Auth handler and database rate limiter
- `packages/core/src/modules/api/contract/auth.ts` — catch-all routes

## Fix

Prefer an upstream fix that matches routes before counting requests. Verify that unknown paths return 404 without adding rows and that valid endpoints keep their default limits.
