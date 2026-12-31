---
name: shared-session-identity-guard
subject: Cookie-authenticated requests that depend on the identity shown in the UI.
requirement: Keep account mismatch protection in shared API client and
  authentication code. Keep endpoint contracts and feature handlers free of
  per-endpoint expected identity parameters and duplicate session checks.
purpose: Protect all authenticated features consistently when another tab
  changes the session.
---
