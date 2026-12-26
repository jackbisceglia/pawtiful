# Auth rate limits reset and aren't shared

## Problem

Better Auth counts attempts in memory. Each Worker isolate keeps its own counts and loses them when it's evicted, so the limits on password sign-in don't hold across requests. Someone can guess passwords faster than intended. No test checks that the limit is on in production or counts each visitor separately.

## Where

- `packages/api/src/auth/auth.ts` — `rateLimit`

## Fix

Set `rateLimit.storage` to `"database"` with a rate limit table and migration, or give Better Auth a shared secondary storage. Test that a second auth instance sees the first one's count, that repeated sign-ins over HTTPS get a 429, and that two IP addresses are counted separately.
