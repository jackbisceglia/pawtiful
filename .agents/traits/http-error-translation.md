---
name: http-error-translation
subject: Typed failures reaching an HTTP handler from a domain or infrastructure service.
requirement: >
  Translate known failure tags at the HTTP boundary into errors declared by
  the endpoint. Keep infrastructure causes in server-side diagnostics and
  return the endpoint's generic server error for those failures.
purpose: Give clients stable failure semantics while retaining the diagnostic cause on the server.
---

For a Location lookup, a missing Location may map to the endpoint's
not-found response. A failed database read uses the generic server error.
