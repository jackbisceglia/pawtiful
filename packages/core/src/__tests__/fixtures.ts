import { Array, DateTime, Effect, Layer, Predicate, Tracer } from "effect";
import { SecureRandom } from "effect/crypto";
import { TestClock } from "effect/testing";

import { Database } from "../lib/database/service.js";
import { DatabaseTest } from "../lib/database/testing.js";
import { IdLayer } from "../lib/id/service.js";
import {
  eventsTable,
  type EventInsertRow,
} from "../modules/events/contract/sql.js";
import { EventsLayer } from "../modules/events/impl/layer.js";
import {
  guestsTable,
  type GuestInsertRow,
} from "../modules/guests/contract/sql.js";
import { GuestsLayer } from "../modules/guests/impl/layer.js";
import {
  locationsTable,
  type LocationInsertRow,
} from "../modules/locations/contract/sql.js";
import { LocationsLayer } from "../modules/locations/impl/layer.js";
import {
  usersTable,
  type UserInsertRow,
} from "../modules/users/contract/sql.js";
import { UsersLayer } from "../modules/users/impl/layer.js";
import {
  type VisitGuestInsertRow,
  type VisitInsertRow,
  visitGuestsTable,
  visitsTable,
} from "../modules/visits/contract/sql.js";
import { VisitsLayer } from "../modules/visits/impl/layer.js";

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

export const testId = (n: number) =>
  `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;

export const setTime = (instant: string | DateTime.Utc) =>
  TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe(instant)));

type UserFixture = Pick<UserInsertRow, "id"> &
  Partial<Pick<UserInsertRow, "email" | "name" | "image">> & {
    readonly archivedAt?: DateTime.Utc;
  };

export const insertUsers = Effect.fnUntraced(function* (
  rows: readonly UserFixture[],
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

export const insertLocation = Effect.fnUntraced(function* (
  id: LocationInsertRow["id"],
) {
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

type GuestFixture = Pick<GuestInsertRow, "id" | "userId"> &
  Partial<Pick<GuestInsertRow, "name" | "photo">> & {
    readonly archivedAt?: DateTime.Utc;
    readonly createdAt?: DateTime.Utc;
  };

export const insertGuests = Effect.fnUntraced(function* (
  rows: readonly GuestFixture[],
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

type EventFixture = Pick<EventInsertRow, "id" | "locationId"> & {
  readonly startsAt: DateTime.Utc;
};

export const insertEvents = Effect.fnUntraced(function* (
  rows: readonly EventFixture[],
) {
  const database = yield* Database;
  yield* database.insert(eventsTable).values(
    rows.map(({ startsAt, ...row }): EventInsertRow => ({
      ...row,
      startsAt: DateTime.toDateUtc(startsAt),
      _tag: "implicit",
      details: { _tag: "implicit" },
    })),
  );
});

type VisitFixture = Pick<VisitInsertRow, "id" | "eventId" | "userId"> & {
  readonly guestIds: readonly VisitGuestInsertRow["guestId"][];
};

export const insertVisit = Effect.fnUntraced(function* (row: VisitFixture) {
  const database = yield* Database;
  const { guestIds, ...visit } = row;

  if (Array.isReadonlyArrayEmpty(guestIds)) {
    yield* database.insert(visitsTable).values(visit);
    return;
  }
  const guests = database.$with("guests").as(
    database.insert(visitGuestsTable).values(
      guestIds.map((guestId) => ({
        visitId: visit.id,
        guestId,
        userId: visit.userId,
      })),
    ),
  );
  yield* database.with(guests).insert(visitsTable).values(visit);
});

export const withDatabaseOperations = Effect.fnUntraced(function* <A, E, R>(
  effect: Effect.Effect<A, E, R>,
) {
  const spans: Tracer.NativeSpan[] = [];
  const tracer = Tracer.make({
    span(options) {
      const span = new Tracer.NativeSpan(options);
      spans.push(span);
      return span;
    },
  });

  const result = yield* effect.pipe(Effect.withTracer(tracer));
  const operations = spans
    .map(
      (span) =>
        span.attributes.get("db.query.text") ??
        span.attributes.get("db.operation.name"),
    )
    .filter(Predicate.isString);

  return { result, operations };
});
