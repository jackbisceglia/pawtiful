---
name: render-locally-known-content-immediately
subject: Loading states for views that combine local and remote data
requirement: Render content that can be computed from the URL, clock, or other
  available local data immediately. Keep navigation that only changes local
  state or the URL enabled. Limit placeholders and disabled actions to the parts
  that depend on missing data.
purpose: Keep useful content and controls available throughout a request and
  avoid unnecessary loading transitions.
---
