# Switching between sign-in and sign-up drops focus

## Problem

Pressing Enter on "Create an account" or "Sign in" inside the dialog swaps the form and removes the link that had focus. Focus falls back to the page, so a screen reader may not announce the new form. The next Tab still lands on the first field.

## Where

- `packages/web/src/features/auth/form.component.ts` — `AuthFooter`
- `packages/web/src/features/auth/dialog.component.ts`

## Fix

Move focus to the dialog, or to the new form's first field, after switching. Check it with a screen reader.
