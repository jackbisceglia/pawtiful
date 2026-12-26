# Auth drops Better Auth's types and keeps its definition out of core

## Problem

The web auth layer describes Better Auth's responses with its own `Rejection` and `Response` types, where the data is `unknown`. The client's own types are lost, so a Better Auth update that changes a response, or a typo in an error code, isn't caught by the type check.

Some auth definitions should also move to core. The password limits are there now, but the Better Auth definition still lives in the API.

## Where

- `packages/web/src/lib/auth/layer.ts` — `Rejection`, `Response`, `request` and the error codes
- `packages/api/src/auth/auth.ts` — the Better Auth setup

## Fix

- Make `request` generic over a `Response<A>`, take the error type from the client, and match on the client's `$ERROR_CODES`. Keep checking at runtime that `code` is a string: the types say it is, but a response can contain `null`. Keep the schema check on the session.
- Decide what else moves to core, including whether the Better Auth definition does. The setup depends on request headers, response cookies and the Worker's database connection, so those parts would stay in the API.
