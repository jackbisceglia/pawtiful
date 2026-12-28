# Park pages aren't rendered on the server

## Problem

`/parks` and `/parks/:id` are public, but the server sends only the "Checking your session" splash, like it does for private pages. The browser then fetches the parks.

- **Missing parks:** `/parks/:id` for a park that doesn't exist is sent with a 200. The browser then shows "Page not found" inside the app and adds `noindex`.
- **Search and link previews:** anything that doesn't run JavaScript sees the splash instead of the park. Every park also has the same title, "Park schedule".
- **Speed:** visitors wait for the session check before they see a public page.

## Where

- `packages/web/src/App.ts`: every app route waits for the session
- `packages/web/src/routes/(app)/@parks/`: the pages
- `packages/web/src/lib/layout/navbar.component.ts`: needs the session to draw
- `packages/web/src/lib/api/layer.ts` and `packages/web/src/entry.server.ts`: the server's API client is disabled

## Fix

Render public pages on the server and keep the splash for private ones (dashboard, profile).

- **API client:** use `ApiClientLayer` on the server and delete `DisabledApiClientLayer`. The build prerenders `/`, so it then needs `VITE_API_URL_BASE`, which CI and the deploy workflow's build step don't set.
- **Status:** pass `status` to `layerHttp` so that a page that draws `NotFound` is sent with a 404. A render waits 500 ms for its queries by default, so a slower API still gets a 200.
- **Session:** draw park pages before the session check finishes. Reserve the navbar's account corner until then, so "Sign in" doesn't flash for a signed-in User.
- **Titles:** use the park's name.
