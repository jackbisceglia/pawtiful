# Pawtiful — Brain Dump

## Core Idea & Use Case

An app where pet owners can see if other pet owners are bringing their dogs to the dog park.

- Each person has their own profile on their account, along with their dog (the animal they're bringing).
- Profile pictures are important so you can recognize a dog just by its picture, or by the name of the dog or the person.
- **Locations / Parks:**
  - Lots of parks within Brookline, Massachusetts.
  - Start out with just one of the few parks nearby (starting with **Griggs Park**), then expand out so different parks can be different places you visit.
- **Core loop:**
  - Open the app as a user and say: *"I have my pet and I want to go to the park at this time."*
  - Other people can come into the app and see what pets and people are going to what parks at what time.

---

## MVP (Starting Point)

Two concrete user stories to start with:

1. **Schedule a visit:** As a user, I want to schedule a visit to **Griggs Park** (the park closest to me right now) with **William** (my dog) for **5 p.m. on December 5th**.
2. **Check who's going:** As a user, I want to log off of work before **5 p.m. on December 5th** and check to see if **Birdie** (another dog) is also going to be visiting Griggs Park.

---

## Data Models (Generic Baseline)

The goal is to build baseline data models that are generic enough to work for any concept—not just specific to parks and bringing dogs.

### 1. User
- Created date (when the user was created)
- Attached to the user's email
- Authentication for logging in (password, email code, text message code, or something similar)
- Profile info (person's name, picture)
- Reference to the **Guests** that the user has created

### 2. Guest
- Someone/something you could or could not be bringing with you (in this app: the dog you're bringing)
- Name
- Profile picture
- Linked/tagged to the **User** who created it

### 3. Location
- In this scenario: the park
- Title of the location
- Based off of postal code and/or longitude & latitude (so it can eventually be built into a map)
- **Timed notes:** Notes about construction, renovations, or any other bigger note that has a time frame
- **About section:** Details about the park that shouldn't change often (e.g., descriptions, how big the park is, what it's best for in terms of dog obedience levels, what else is in the park like a playground, baseball field, or soccer field where soccer games are played)

### 4. Event
- Date and time
- Location
- Every time a user visits a park, that creates a new event (associated with the user and any guest(s) they're bringing)

---

## Future Ideas

- **Groups & Group Chat:** Join a group and get a notification whenever someone in that group says they're going to a park.
- **Map View:** Use postal code / latitude & longitude to browse parks on a map.
- **Rich Park Info:** Store details like renovation/construction notices, park size, best fit for different dog obedience levels, and nearby amenities/activities (playground, baseball field, soccer field/games).
- **Broader Scale:** Expand to more parks beyond Brookline, MA, and keep the core data models flexible enough to support other concepts beyond dog parks.

---

## Open Questions

- **Authentication:** Should login use a password, a code sent to email, a text message (SMS) code, or something else?
- **Location data:** Start with postal code, latitude/longitude, or both?
- **Guests on an Event:** Since a guest is something you *"could or could not be bringing with you,"* should an Event support zero, one, or multiple guests?
- **Park "About" & Timed Notes:** Should park details (size, obedience levels, playground/fields) be structured fields or freeform text? Who creates/updates timed construction or renovation notes?
- **Visibility & Privacy:** When checking if Birdie is going to Griggs Park, is all park attendance public to logged-in users by default (until groups exist)?

---

## Follow-up Thoughts (Log)

### Authentication
- Prefer a **code sent to the email** connected to the user account.

### Guests on an Event
- **Minimum: 1** (do not support zero guests—the main goal is still bringing a dog to the park).
- **Maximum: 5 or 10?** Leaning toward max 5 since most people won't bring that many, though considering edge cases like a dog walker bringing multiple dogs (maybe up to 10—still undecided).

### Park Notes vs. Characteristics ("About")
- **Timed notes** (e.g., construction/renovations): Should be input by the **builder of the app** (admin), rather than open user input.
- **Characteristics (replacing freeform "about" paragraphs):**
  - Instead of letting anyone dump a paragraph review, define a **master list of valid park characteristics** as constants/enums on the backend (e.g., `playground`, `baseball_field`, sports stuff, etc.).
  - Add a `characteristics` field on the **Location** table/data model: an array containing a subset of that master list.
  - Enforce a **code invariant** that every characteristic in a location's array belongs to the master list of valid characteristics.
  - **Display layer (frontend):** Map backend characteristics to emojis/icons (e.g., slide emoji for playground, baseball emoji for baseball field), paired with some level of detail like hover text/labels so users know what an icon means (e.g., a slide means there's a kid's playground).
  - **Phased rollout:**
    1. Start by hardcoding characteristics for the initial parks we add.
    2. Later, allow selecting characteristics from the master list when adding a new park to the database.
    3. Eventually, allow users to submit a park review and pick characteristics from the master list, which can be digested and added to the location's data model.

### Visibility & Privacy
- **MVP:** Keep everything **public** to start. Since early users will be people we told about the app, it's fine if they see each other's dogs and visits.
- **Future (additive permissions):**
  - Introduce a **friends feature / friends list** and profile privacy settings (e.g., who can see pictures of you and your dog: anyone vs. logged-in users vs. friends; logged-out users might only see the dog's name and visits, or similar).
  - Layer permissions on additively later—start with UI-level permissions, then bake relationship/visibility checks into the backend.
