# A failed save can go unnoticed after leaving a park

## Problem

Star a park and go to Home before the save finishes. If the request fails, Home gives no feedback. Returning to the park clears the failure before the User can see it. Removing a park has the same problem.

## Where

- `packages/web/src/features/locations/saved-updates.component.ts`
- `packages/web/src/features/locations/header.component.ts`
- `packages/web/src/App.ts`

## Fix

Surface a background failure once, for example in an accessible app-wide toast naming the park and the action. Keep feedback inline when the User is still on the park page. Avoid duplicate alerts and discard any pending feedback on sign-out or account change. Test a failed save and removal after navigating to Home.
