# Self-host the UI fonts

**Problem** — `packages/web/index.html` loads Bricolage Grotesque from Google Fonts: a third-party request on every first visit, and the `Bricolage Fallback` `@font-face` metrics are approximate, so text shifts a little when the web font swaps in.

**Where** — `packages/web/index.html`, `packages/web/src/styles/tokens.css` (`Bricolage Fallback`).

**Fix** — Ship the woff2 file with the app, drop the Google Fonts links, and regenerate the fallback metrics from the shipped file with fontaine or Capsize.
