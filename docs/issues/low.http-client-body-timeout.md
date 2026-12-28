# HTTP client timeout doesn't bound response body reads

## Problem

`HttpClient.timeout("10 seconds")` in `BrowserHttpClientLayer` bounds receiving response headers, not reading or decoding a stalled response body. A response whose headers arrive immediately but whose body stalls can leave loading states open indefinitely.

## Where

- `packages/web/src/lib/api/layer.ts`

## Fix

Bound response-body consumption as well, being careful not to break future streaming endpoints if buffering before `HttpClient.timeout`. Keep timeout failures in the typed error channel, and add a test for a stalled body.
