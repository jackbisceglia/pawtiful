# Pages under a park each load it themselves

## Problem

The park page and its flyer both load the park, then handle loading, a failed request and a missing park on their own. Each new page under `/parks/:id`, such as park details, has to repeat that, and the copies can drift apart.

## Where

- `packages/web/src/routes/(app)/@parks/[id]/page.ts`
- `packages/web/src/routes/(print)/@parks/[id]/@flyer/page.ts`

## Fix

When a second app page is added under `/parks/:id`, add `(app)/@parks/[id]/layout.ts`. It loads the park once, draws the loading, error and missing states, and passes the `Location` to the page inside it.

Decide then whether the flyer joins it. The flyer is a public page without the navbar, and it doesn't wait for the session, so it can't use the app's frame as it is.
