import { Array, DateTime, Effect, Layer } from "effect";
import { SecureRandom } from "effect/crypto";
import { TestClock } from "effect/testing";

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

export const setTime = (instant: string | DateTime.Utc) =>
  TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe(instant)));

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
    readonly archivedAt?: DateTime.Utc;
  }[],
) {
  const database = yield* Database;
  yield* database.insert(usersTable).values(
    rows.map(({ id, email, name, archivedAt, ...rest }) => ({
      id,
      email: email ?? `${id}@example.com`,
      name: name ?? "User",
      archivedAt: archivedAt && DateTime.toDateUtc(archivedAt),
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
    readonly archivedAt?: DateTime.Utc;
    readonly createdAt?: DateTime.Utc;
  }[],
) {
  const database = yield* Database;
  yield* database.insert(guestsTable).values(
    rows.map(({ name, photo, archivedAt, createdAt, ...rest }) => ({
      name: name ?? "Guest",
      archivedAt: archivedAt && DateTime.toDateUtc(archivedAt),
      createdAt: createdAt && DateTime.toDateUtc(createdAt),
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
    readonly startsAt: DateTime.Utc;
  }[],
) {
  const database = yield* Database;
  yield* database.insert(eventsTable).values(
    rows.map(({ startsAt, ...row }): typeof eventsTable.$inferInsert => ({
      ...row,
      startsAt: DateTime.toDateUtc(startsAt),
      _tag: "implicit",
      details: { _tag: "implicit" },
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

  if (Array.isReadonlyArrayNonEmpty(guestIds)) {
    yield* database.insert(visitGuestsTable).values(
      guestIds.map((guestId) => ({
        visitId: visit.id,
        guestId,
        userId: visit.userId,
      })),
    );
  }
});
