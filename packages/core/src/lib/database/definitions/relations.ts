import { defineRelations } from "drizzle-orm";

import * as schema from "./schema.js";

export const relations = defineRelations(schema, (r) => ({
  usersTable: {
    authSessions: r.many.authSessionsTable({
      from: r.usersTable.id,
      to: r.authSessionsTable.userId,
    }),
    authAccounts: r.many.authAccountsTable({
      from: r.usersTable.id,
      to: r.authAccountsTable.userId,
    }),
    savedLocations: r.many.locationsTable({
      from: r.usersTable.id.through(r.savedLocationsTable.userId),
      to: r.locationsTable.id.through(r.savedLocationsTable.locationId),
    }),
    guests: r.many.guestsTable({
      from: r.usersTable.id,
      to: r.guestsTable.userId,
    }),
    visits: r.many.visitsTable({
      from: r.usersTable.id,
      to: r.visitsTable.userId,
    }),
  },
  authSessionsTable: {
    user: r.one.usersTable({
      from: r.authSessionsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  authAccountsTable: {
    user: r.one.usersTable({
      from: r.authAccountsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
  },
  guestsTable: {
    user: r.one.usersTable({
      from: r.guestsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    visitGuests: r.many.visitGuestsTable({
      from: r.guestsTable.id,
      to: r.visitGuestsTable.guestId,
    }),
  },
  locationsTable: {
    savedBy: r.many.usersTable({
      from: r.locationsTable.id.through(r.savedLocationsTable.locationId),
      to: r.usersTable.id.through(r.savedLocationsTable.userId),
    }),
    events: r.many.eventsTable({
      from: r.locationsTable.id,
      to: r.eventsTable.locationId,
    }),
  },
  eventsTable: {
    location: r.one.locationsTable({
      from: r.eventsTable.locationId,
      to: r.locationsTable.id,
      optional: false,
    }),
    visits: r.many.visitsTable({
      from: r.eventsTable.id,
      to: r.visitsTable.eventId,
    }),
  },
  visitsTable: {
    event: r.one.eventsTable({
      from: r.visitsTable.eventId,
      to: r.eventsTable.id,
      optional: false,
    }),
    user: r.one.usersTable({
      from: r.visitsTable.userId,
      to: r.usersTable.id,
      optional: false,
    }),
    guests: r.many.guestsTable({
      from: r.visitsTable.id.through(r.visitGuestsTable.visitId),
      to: r.guestsTable.id.through(r.visitGuestsTable.guestId),
    }),
  },
  visitGuestsTable: {
    visit: r.one.visitsTable({
      from: r.visitGuestsTable.visitId,
      to: r.visitsTable.id,
      optional: false,
    }),
    guest: r.one.guestsTable({
      from: r.visitGuestsTable.guestId,
      to: r.guestsTable.id,
      optional: false,
    }),
  },
}));
