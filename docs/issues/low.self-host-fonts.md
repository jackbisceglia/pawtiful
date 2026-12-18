# Self-host the UI fonts

**Problem** — `packages/web/index.html` loads Plus Jakarta Sans and Nunito from Google Fonts: a third-party request on every first visit, and the `Jakarta Fallback` `@font-face` metrics are approximate, so text shifts a little when the web font swaps in.

**Where** — `packages/web/index.html`, `packages/web/src/styles/tokens.css` (`Jakarta Fallback`).

**Fix** — Ship the woff2 files with the app (subset Nunito to the wordmark's glyphs), drop the Google Fonts links, and regenerate the fallback metrics from the shipped files with fontaine or Capsize.
