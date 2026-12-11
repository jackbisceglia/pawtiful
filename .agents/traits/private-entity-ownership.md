---
name: private-entity-ownership
subject: Core operations that read or mutate a private resource owned by a User.
requirement: >
  Scope access by both the resource ID and the authenticated User ID. Use the
  same entity-not-found error for a missing resource and a resource belonging
  to another User.
purpose: Enforce ownership without revealing whether another User's resource exists.
---

`Guests.update` can match both `guestId` and `userId` and return
`GuestNotFound` when the lookup misses.
