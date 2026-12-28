# Park pages aren't rendered on the server

## Problem

The server sends the public layout and loading state for `/parks` and `/parks/:id`. The browser fetches the Location data and checks the session in parallel.

- **Missing parks:** `/parks/:id` for a park that doesn't exist is sent with a 200. The browser then shows "Page not found" inside the app and adds `noindex`.
- Search engines and link previews that skip JavaScript never see the park data. Every park also has the same title, "Park schedule".
- The browser must hydrate the page before it can request Location data.

## Where

- Both pages in `packages/web/src/routes/(app)/@parks/` defer their query layers with `{ server: false }`.
- `packages/web/src/lib/api/layer.ts` and `packages/web/src/entry.server.ts`: the server's API client is disabled

## Fix

Enable server rendering of both Location queries.

- **API client:** use `ApiClientLayer` on the server and delete `DisabledApiClientLayer`. The build prerenders `/`, so it then needs `VITE_API_URL_BASE`, which CI and the deploy workflow's build step don't set.
- **Status:** pass `status` to `layerHttp` so that a page that draws `NotFound` is sent with a 404. A render waits 500 ms for its queries by default, so a slower API still gets a 200.
- **Titles:** use the park's name.
