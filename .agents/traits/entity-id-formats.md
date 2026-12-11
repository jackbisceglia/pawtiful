---
name: entity-id-formats
subject: Identifier definitions and persistence for User, Guest, Location, Event, and Visit.
requirement: >
  Use branded UUIDv4 IDs from Id for User, Guest, Event, and Visit, and a branded
  12-character URL-safe DisplayId for Location. Store these entity IDs in
  PostgreSQL text columns.
purpose: Keep entity identifiers type-safe and keep public Location IDs short enough for links and QR codes.
---
