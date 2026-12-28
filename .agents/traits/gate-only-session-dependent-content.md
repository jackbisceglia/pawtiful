---
name: gate-only-session-dependent-content
subject: Views that combine public content with authentication-dependent content.
requirement: Load and display public content independently of the session check.
  Wait for a confirmed session state only for private content, personalization
  and controls that depend on it. Keep public content usable if the check fails.
purpose: Let visitors use public pages without waiting for authentication or
  seeing account controls for the wrong session.
---
