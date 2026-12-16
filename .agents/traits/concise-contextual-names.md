---
name: concise-contextual-names
subject: Names of functions and values at their call sites.
requirement: Prefer a short, precise name that describes the value or operation
  in context. Drop qualifiers that repeat information already clear from the
  call or suggest a different established concept. Keep qualifiers that
  distinguish meaningful alternatives.
purpose: Let readers understand calls without decoding redundant or misleading terms.
---
For shared Cloudflare Worker settings, workerSettings("api") distinguishes the target and avoids suggesting a browser service worker, as serviceWorkerDefaults("api") might.