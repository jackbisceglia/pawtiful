# `App` holds redirects that belong to pages

## Problem

A page's rules are spread over several places, so a new page can miss one.

- **Redirects:** private pages draw nothing without a `User`, but `App` redirects from its own `PrivateRoute` list. A private page missing from that list shows an empty page instead of redirecting.
- **Early redirect:** the inline script that sends a signed-in User from `/` to the dashboard repeats the storage key and both paths by hand. If one changes, the script silently stops working or sends people to the wrong page.

## Where

- `packages/web/src/App.ts` — `PrivateRoute`, `RouteChanged`, `UserSignedIn`, `UserSignedOut`
- `packages/web/src/routes/` — the pages
- `packages/web/index.html` — the inline script
- `packages/web/src/lib/auth/layer.ts` — `SIGNED_IN_KEY`

## Fix

- **Redirects:** wrap the private pages in a guard component beside `(app)/layout.ts` that goes to Home without a `User`. `LandingPage` goes to the dashboard with one. Both check when they mount and when the session changes. `App` keeps only the redirect after signing in through the dialog, because it knows which page the dialog was opened over. Update the redirect rule in `AGENTS.md`.
- **Early redirect:** keep the script, since only it runs before the first paint, but build it from the shared key and `Routes` when Vite transforms `index.html`.
