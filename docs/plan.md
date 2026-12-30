# Pawtiful — Project Plan

Source of truth for product requirements, domain concepts, invariants, and MVP scope. See [GLOSSARY.md](./GLOSSARY.md) for canonical domain terminology and [adr/](./adr/) for key architectural decisions.

---

## 1. Product Goal

Pawtiful is a location-based visit-coordination app—starting with dog parks in Brookline, MA—that lets pet owners post when they are heading to a park with their dog and see which other dogs and owners are going at what times.

---

## 2. MVP Scope & Core User Stories

The MVP is **location-centric** and seeded with **Griggs Park** (Brookline, MA), validating two core stories:

1. **Schedule a visit:** As a signed-in `User`, I can schedule a `Visit` to **Griggs Park** with my `Guest` **William** for **5:00 PM on December 5th**.
2. **Check who's going:** As a viewer (signed in or not), I can open **Griggs Park**'s schedule before **5:00 PM on December 5th** and see whether **Birdie** is also visiting.

---

## 3. Architecture & Access Principles

- **API-first:** Design the data model and HTTP API cleanly first so multiple clients can sit on top.
- **MVP client:** Mobile-first web app (easy to share with neighbors via link or QR code), with an **iOS app** planned later on the same API.
- **IDs over slugs:** Entities use generated IDs rather than human-typed URL slugs. Public `Location` URLs and park QR codes use a short, URL-safe 12-character NanoID (`DisplayId`); every other entity uses a UUIDv4 (`Id`).
- **Public reads, authenticated writes:**
  - Viewing a `Location`'s schedule (`Event`s and `Visit`s) is **public** (no login wall).
  - Creating/editing/canceling `Visit`s and managing `User`/`Guest` profiles requires signing in.
- **Authentication:** Explicit signup with **email + display name + password**; returning `User`s sign in with their **password** or an **email verification code** (OTP). OTP sign-in never creates an account.
- **Custom domains:** Production serves the Web app at `https://pawtiful.fyi` and the API at `https://api.pawtiful.fyi`. Other deployed stages prefix each hostname with the stage label, as in `staging.pawtiful.fyi` and `staging.api.pawtiful.fyi`. Local development stages (`dev_*`) skip custom domains.

Before deploying, confirm that `pawtiful.fyi` is an active zone in the Cloudflare account used by Alchemy, that deployment credentials can manage the zone settings and Workers, and that the target hostnames are free of conflicting DNS records or Worker attachments. Cloudflare provisions the DNS records and TLS certificates when the Workers attach their [custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/). If production Alchemy state tracks the previous zone, review the zone replacement and Worker domain changes in the plan before applying it.

---

## 4. Domain Model & Invariants

All entities use generic domain names so the baseline model extends naturally beyond dog parks (see [ADR 0001](./adr/0001-generic-domain-entities.md)).

### `User`
- **Fields:** `id` (UUID), `email` (unique, stored lowercase), `emailVerified`, `displayName` (required), `photo` (optional), `createdAt`.
- **Invariants:**
  - A `User` can exist with **0 `Guest`s** (signup is not blocked on creating a `Guest`, and users retain their account/history if all `Guest`s are archived).
  - A `User` must have at least 1 active (non-archived) `Guest` to create a `Visit`.
  - Deleting a `User` permanently removes their credentials, sessions, `Guest`s and all past and future `Visit`s. Only implicit `Event`s left empty are removed.

### `Guest`
- **Fields:** `id` (UUID), `userId` (owner), `name` (required), `photo` (required), `archivedAt` (soft delete), `createdAt`.
- **Invariants:**
  - Belongs to a single `User`; only the owning `User` can create, edit, or archive their `Guest`s.
  - A **photo is required** when creating a `Guest` (visual recognition of dogs is core to the product).
  - A `User` has at most **10 active `Guest`s**.
  - Deleting a `Guest` is a **soft delete (`archived`)**:
    - Preserves historical `Visit` records and database integrity.
    - Removes the `Guest` from the `User`'s active picker.
    - Prunes the `Guest` from any **future** `Visit`s; if a future `Visit` is left with 0 `Guest`s, that `Visit` is canceled (and if its implicit `Event` is left with 0 `Visit`s, the `Event` is deleted).

### `Location`
- **Fields:** `id` (12-character NanoID), `title`, flat address (`address` (optional), `city`, `region`, `zip`, `country`), `latitude`, `longitude`, `timezone` (IANA, e.g. `America/New_York`), `createdAt`.
- **MVP:** Seeded with **Griggs Park** (easy to add more Brookline parks to the seed; no in-app park creation UI in MVP). Coordinates and postal code are stored from day one to support a future map view; `timezone` keeps displayed times in the park's local time.

### `Event`
- **Fields:** `id` (UUID), `locationId`, `startsAt` (start time only—no end time or duration), `_tag`, `details` (discriminated union payload).
- **Discriminated Union** (see [ADR 0002](./adr/0002-discriminated-union-events.md)):
  - **Implicit `Event` (MVP):** Ownerless gathering representing a 30-minute start slot at a `Location`.
  - **Explicit `Event` (Future):** Hosted gathering (e.g., birthday party, breed meetup) with host user ID, title, description, etc. encoded in its `details` variant—avoiding nullable host columns on the base entity.
- **Invariants:**
  - `startsAt` snaps to **30-minute increments** (`:00`, `:30`).
  - At most **one implicit `Event` per `(locationId, startsAt)`**.
  - Implicit `Event`s are **server-managed** as part of the `Visit` lifecycle: atomically created when the first `Visit` schedules that slot, and deleted when the last `Visit` leaves.

### `Visit`
- **Fields:** `id` (UUID), `eventId`, `userId`, `guestIds` (1–10 active `Guest`s owned by `userId`), `createdAt`.
- **Invariants:**
  - **Min 1, max 10** `Guest`s per `Visit`, all owned by `userId` and non-archived.
  - At most **one `Visit` per `(eventId, userId)`**.
  - Full CRUD for the owning `User` (create, view, edit `Guest`s or move to another 30-minute slot, cancel/delete).
  - Moving a `Visit` to another time or canceling it deletes the implicit `Event` if no `Visit`s remain.
  - `Visit`s can be created, edited, moved or canceled for the **current 30-minute slot or later** (checking in at 5:07 PM for 5:00 PM is allowed); earlier slots are read-only.

---

## 5. API Surface (Conceptual)

Exact routes, schemas, and Effect/Drizzle types will be finalized in the schema & scaffolding phase.

- **Auth:** Sign up (email, display name, password), sign in with password or email code, sign out.
- **Users:** Get/update current `User` profile (`displayName`, optional `photo`).
- **Guests:** Create (requires `name` + `photo`), list active, update, archive (`User`'s own `Guest`s only).
- **Locations:** List seeded `Location`s, get `Location` by `id`.
- **Events (Read-only in MVP):**
  - `GET /locations/:id/events?day=YYYY-MM-DD` — Public read-only query returning `Event`s and their `Visit`s (with `Guest` photos/names and `User` display names) for one calendar day in the Location’s timezone. Omit `day` for today at the Location.
  - *(Future)* `POST /events` for explicit hosted `Event`s.
- **Visits (Authenticated):**
  - `POST /visits` — Atomic creation accepting `{ locationId, startsAt, guestIds }` (or `{ eventId, guestIds }` for "+1" on an existing `Event`). Finds or creates the implicit `Event` for `(locationId, startsAt)` in a single transaction.
  - `PATCH /visits/:id` — Update `guestIds` or move to another `(locationId, startsAt)` (cleaning up the old implicit `Event` if left empty).
  - `DELETE /visits/:id` — Cancel `Visit` (deleting its implicit `Event` if left empty).

---

## 6. MVP Web UI Notes

- **Park-centric timeline:** Google-Calendar-style timeline of 30-minute slots for the day, opened scrolled to about an hour before the current time, with a "now" line and a pill that scrolls back to it.
- **Start-time rows (no duration blocks):** Each `Event` renders as a compact row at its start time showing the attending `Guest` photos + names (and `User` names), with a quick "+1 / I'm going" action.
- **Optional active indicator:** UI may visually highlight `Event`s whose `startsAt` is within the past hour (purely a frontend presentation detail; the API remains time-range-based).
- **Implicit `Event`s stay invisible:** Users simply pick a 30-minute start time and their `Guest`(s) to schedule a `Visit`, or tap "+1" on an existing time row.

---

## 7. Future Features Backlog

Tracked here so nothing from [braindump.md](./braindump.md) is lost as we build the MVP:

1. **`Location` Characteristics:**
   - Backend master list (constants/enums) of valid characteristics (e.g., `playground`, `baseball_field`, `soccer_field`, park size, obedience-level suitability).
   - `characteristics` array on `Location` with a code invariant validating membership in the master list.
   - Frontend display layer mapping characteristics to emojis/icons with descriptive hover text/tooltips.
   - 3-stage rollout: (a) hardcoded on seeded parks → (b) selectable when adding new parks → (c) user-submitted park reviews that suggest characteristics from the master list.
2. **Admin Timed Notes on `Location`:** Time-bounded notices (e.g., construction, renovations) authored by app admins.
3. **Explicit Hosted `Event`s:** Named, hosted gatherings (e.g., birthday parties, breed meetups) via a new `Event` discriminated-union variant and `POST /events`.
4. **More Locations & Map View:** Expand across Brookline, MA and beyond; browse `Location`s on a map using stored `postalCode` / `latitude` / `longitude`.
5. **Groups, Group Chat & Notifications:** Join groups and receive notifications whenever a group member schedules a `Visit`.
6. **Friends & Additive Privacy Controls:** Friends lists and profile visibility tiers (anyone vs. logged-in users vs. friends; optional anonymization of dogs/photos for logged-out viewers—layered on UI first, then enforced in backend).
7. **Discovery & Social:** Dog/owner search, favorites, and following specific `Guest`s (e.g., alerts when Birdie is going to Griggs Park).
8. **Native iOS App:** Built directly on the API-first backend.
