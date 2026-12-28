# Browser API calls trigger a CORS preflight on every request

## Problem

Effect's `HttpClient` attaches `b3` and `traceparent` trace-propagation headers by default, turning simple browser `GET` requests (like `GET /api/locations`) into CORS preflighted requests (`OPTIONS` + `GET`) on every call.

## Where

- `packages/web/src/lib/api/layer.ts`
- `packages/api/src/index.ts`

## Fix

Set `HttpClient.TracerPropagationEnabled` to `false` on `BrowserHttpClientLayer` if browser-to-worker trace propagation is not needed, or configure CORS `maxAge` on `packages/api/src/index.ts`.
