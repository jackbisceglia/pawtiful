# Empty slots are blank

## Problem

A slot nobody is going to shows only its time and Join, over an empty line as tall as a row of dogs. It used to have a trail of paw prints that walked across on hover. The walk took about 4 seconds and repeated on every slot the mouse crossed, and a shorter one didn't settle it, so the prints are gone for now.

## Where

- `packages/web/src/ui/Slot.ts` — `Slot`, where it has no Guests
- `packages/web/src/styles/schedule.css` — `.slot__line`

## Fix

Bring back a livelier version that doesn't repeat down the list. Keep a slot the same height with and without dogs, and any motion off for past slots, touch screens and reduced motion. The old `PawTrail` and its styles are in the history of these two files.
