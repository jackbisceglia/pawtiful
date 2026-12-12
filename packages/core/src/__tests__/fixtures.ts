import { Effect, Layer } from "effect";
import { SecureRandom } from "effect/crypto";

import { Database } from "../lib/database/service.js";
import { DatabaseTest } from "../lib/database/testing.js";
import { IdLayer } from "../lib/id/service.js";
import { eventsTable } from "../modules/events/contract/sql.js";
import { EventsLayer } from "../modules/events/impl/layer.js";
import { guestsTable } from "../modules/guests/contract/sql.js";
import { GuestsLayer } from "../modules/guests/impl/layer.js";
import { locationsTable } from "../modules/locations/contract/sql.js";
import { LocationsLayer } from "../modules/locations/impl/layer.js";
import { usersTable } from "../modules/users/contract/sql.js";
import { UsersLayer } from "../modules/users/impl/layer.js";
import {
  visitGuestsTable,
  visitsTable,
} from "../modules/visits/contract/sql.js";
import { VisitsLayer } from "../modules/visits/impl/layer.js";

/** Every core module on one fresh in-memory database. */
export const TestLayer = Layer.mergeAll(
  UsersLayer,
  GuestsLayer,
  LocationsLayer,
).pipe(
  Layer.provideMerge(VisitsLayer),
  Layer.provideMerge(EventsLayer),
  Layer.provideMerge(IdLayer.pipe(Layer.provide(SecureRandom.layerWebCrypto))),
  Layer.provideMerge(DatabaseTest()),
);

/** A distinct, valid UUIDv4 for seeded rows. */
export const testId = (n: number) =>
  `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

/*
 * Row inserts for state the services cannot or should not create themselves:
 * archived rows, past Visits, fixed ids and timestamps.
 */

export const insertUsers = Effect.fnUntraced(function* (
  rows: readonly {
    readonly id: string;
    readonly email?: string;
    readonly name?: string;
    readonly image?: string | null;
    readonly archivedAt?: Date;
  }[],
) {
  const database = yield* Database;
  yield* database.insert(usersTable).values(
    rows.map(({ id, email, name, ...rest }) => ({
      id,
      email: email ?? `${id}@example.com`,
      name: name ?? "User",
      ...rest,
    })),
  );
});

export const insertLocation = Effect.fnUntraced(function* (id: string) {
  const database = yield* Database;
  yield* database.insert(locationsTable).values({
    id,
    title: `Park ${id}`,
    address: null,
    city: "Brookline",
    region: "MA",
    zip: "02446",
    country: "US",
    latitude: 42.3467,
    longitude: -71.1206,
    timezone: "America/New_York",
  });
});

export const insertGuests = Effect.fnUntraced(function* (
  rows: readonly {
    readonly id: string;
    readonly userId: string;
    readonly name?: string;
    readonly photo?: string;
    readonly archivedAt?: Date;
    readonly createdAt?: Date;
  }[],
) {
  const database = yield* Database;
  yield* database.insert(guestsTable).values(
    rows.map(({ name, photo, ...rest }) => ({
      name: name ?? "Guest",
      photo: photo ?? "https://example.com/guest.png",
      ...rest,
    })),
  );
});

/** Implicit Events at fixed instants. */
export const insertEvents = Effect.fnUntraced(function* (
  rows: readonly {
    readonly id: string;
    readonly locationId: string;
    readonly startsAt: Date;
  }[],
) {
  const database = yield* Database;
  yield* database.insert(eventsTable).values(
    rows.map((row) => ({
      ...row,
      _tag: "implicit" as const,
      details: { _tag: "implicit" as const },
    })),
  );
});

export const insertVisit = Effect.fnUntraced(function* (row: {
  readonly id: string;
  readonly eventId: string;
  readonly userId: string;
  readonly guestIds: readonly string[];
}) {
  const database = yield* Database;
  const { guestIds, ...visit } = row;
  yield* database.insert(visitsTable).values(visit);
  if (guestIds.length > 0) {
    yield* database.insert(visitGuestsTable).values(
      guestIds.map((guestId) => ({
        visitId: visit.id,
        guestId,
        userId: visit.userId,
      })),
    );
  }
});
