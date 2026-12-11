---
name: logical-groups-within-functions
subject: Function bodies with distinct steps or groups of local values.
requirement: Keep statements that serve the same step together and separate
  distinct steps with a blank line. Keep related local declarations adjacent and
  place derived values after the declarations they depend on, before moving on
  to unrelated work.
purpose: Let readers scan a function by its steps and follow where each value
  comes from.
---
```ts
const { locationId, startsAt } = event;
const day = locationDay(startsAt, timeZone);

const guests = visits.flatMap((visit) => visit.guests);
const guestCount = guests.length;

return { locationId, day, guestCount };
```