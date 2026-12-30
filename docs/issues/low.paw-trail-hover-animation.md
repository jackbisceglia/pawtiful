# The paw trail in an empty slot doesn't move

## Problem

Hovering an empty slot used to walk its paw prints across, one after another. It took about 4 seconds and started on every slot the mouse crossed, so it repeated far too often. Waiting for the mouse to rest, then a walk of under a second, didn't settle it, so the animation is off for now and the prints stay still.

## Where

- `packages/web/src/styles/schedule.css` — `.paw-trail`
- `packages/web/src/ui/Slot.ts` — `PawTrail`; each print still has its order in `--i`

## Fix

Bring back a livelier version that doesn't repeat down the list. Keep it off for past slots, on touch screens and with reduced motion, and show it in the Storybook's Schedule page. The two earlier versions are in the history of `schedule.css`: the original walk, and the short one from "walk the paw trail once, quickly".
