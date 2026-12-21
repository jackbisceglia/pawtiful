# `src/ui/` mixes generic primitives with app components

**Problem** — `src/ui/` holds both generic primitives (Button, Badge, Card, Icon) and pieces bound to the domain: `Avatar.ts` only draws dog portraits, and the schedule components (LocationHeader, DogRow, Slot…) are Pawtiful-specific. There's no base avatar to reuse for a User, and nothing stops a primitive from importing app code.

**Where** — `packages/web/src/ui/Avatar.ts`, `packages/web/src/ui/Schedule.ts`, `packages/web/src/styles/schedule.css`.

**Fix** — Keep generic primitives in `src/ui/`, including a base `Avatar` (size, plus image, initials or a child). Move app-level pieces to `src/components/`: `GuestAvatar` (base Avatar plus the dog portrait) and the schedule components. `components/` may import `ui/`, never the reverse.
