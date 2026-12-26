# Focus rings are hard to see over the landing page's sky

## Problem

Links and buttons over the landing page's sky use the default focus ring, which is dark blue on dark blue. The contrast is about 2:1 and should be at least 3:1, so people who use a keyboard can lose track of where they are. It affects the logo, "Sign in" and the hero button.

## Where

- `packages/web/src/routes/(marketing)/landing/index.css` — `.masthead`, `.hero`

## Fix

Set `--color-focus: #fff` on the masthead and the hero, as `packages/web/src/lib/layout/index.css` does for the app's header.
