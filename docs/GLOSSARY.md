# Pawtiful

Core domain language for Pawtiful, a location-based meetup and visit-coordination app (initially focused on dog parks).

## Language

**User**:
A registered person with an account who manages **Guests** and schedules trips to a **Location**.
_Avoid_: Account, member, owner, person

**Guest**:
A companion (such as a dog) owned by a **User** that they bring to a **Location**.
_Avoid_: Pet, dog, animal, attendee

**Location**:
A physical place (such as a park) where **Users** bring their **Guests**.
_Avoid_: Park, venue, spot, place

**Event**:
A discrete scheduled gathering at a **Location** starting at a specific time, which **Users** can join with a **Visit**. **Events** are either *implicit* (ownerless, created and cleaned up automatically with **Visits**) or *explicit* (hosted gatherings such as a birthday party, with a host and details).
_Avoid_: Session, meetup, slot, gathering

**Visit**:
A **User**'s attendance at an **Event** along with one or more of their **Guests**.
_Avoid_: Visitor, RSVP, check-in, attendance
