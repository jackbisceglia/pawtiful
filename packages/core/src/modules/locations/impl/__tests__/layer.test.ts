import { describe, expect, layer } from "@effect/vitest";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Option, Schema } from "effect";

import {
  insertUsers,
  testId,
  TestLayer,
} from "../../../../__tests__/fixtures.js";
import { Database } from "../../../../lib/database/service.js";
import { UserId } from "../../../users/contract/schema.js";
import { Users } from "../../../users/contract/service.js";
import { LocationId, LocationInsert } from "../../contract/schema.js";
import { locationsTable, savedLocationsTable } from "../../contract/sql.js";
import { Locations } from "../../contract/service.js";

const BASE: typeof LocationInsert.Encoded = {
  id: "test-loc-001",
  title: "Test Park",
  address: null,
  city: "Brookline",
  region: "MA",
  zip: "02446",
  country: "US",
  latitude: 42.3389,
  longitude: -71.1266,
  timezone: "America/New_York",
};

const decodeLocationInsert = Schema.decodeSync(LocationInsert);
const makeLocation = (
  overrides: Partial<typeof LocationInsert.Encoded>,
): LocationInsert => decodeLocationInsert({ ...BASE, ...overrides });

const layerOptions = { timeout: "30 seconds" } as const;

describe("Locations", () => {
  layer(TestLayer, layerOptions)("layer", (it) => {
    it.effect("upserts a Location and reads it back", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const input = makeLocation({
          id: "test-alpha01",
          title: "Alpha Park",
          zip: "02445",
        });

        yield* locations.upsert(input);
        const location = yield* locations.get(input.id, Option.none());

        expect(location).toMatchObject({
          id: "test-alpha01",
          title: "Alpha Park",
          address: null,
          city: "Brookline",
          region: "MA",
          zip: "02445",
          country: "US",
          latitude: 42.3389,
          longitude: -71.1266,
        });
        expect(DateTime.zoneToString(location.timezone)).toBe(
          "America/New_York",
        );
      }),
    );

    it.effect(
      "upserts in place, preserving createdAt and bumping updatedAt",
      () =>
        Effect.gen(function* () {
          const locations = yield* Locations;
          const database = yield* Database;
          const id = "test-beta001";
          const createdAt = new Date("2026-01-02T03:04:05.000Z");

          yield* locations.upsert(makeLocation({ id, title: "Beta Park" }));
          yield* database
            .update(locationsTable)
            .set({ createdAt, updatedAt: createdAt })
            .where(eq(locationsTable.id, id));

          const updated = yield* locations.upsert(
            makeLocation({ id, title: "Beta Park (Renamed)", zip: "02445" }),
          );
          const rows = yield* database.query.locationsTable.findMany({
            where: { id },
            columns: { createdAt: true },
          });

          expect(rows).toEqual([{ createdAt }]);
          expect(updated.title).toBe("Beta Park (Renamed)");
          expect(updated.zip).toBe("02445");
          expect(DateTime.toEpochMillis(updated.createdAt)).toBe(
            createdAt.getTime(),
          );
          expect(DateTime.toEpochMillis(updated.updatedAt)).toBeGreaterThan(
            createdAt.getTime(),
          );
        }),
    );

    it.effect("lists every Location ordered by title and then id", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;

        yield* locations.upsert(
          makeLocation({ id: "list-z-00002", title: "Zeta Field" }),
        );
        yield* locations.upsert(
          makeLocation({ id: "list-a-00001", title: "Aardvark Park" }),
        );
        yield* locations.upsert(
          makeLocation({ id: "list-b-00003", title: "Brookline Common" }),
        );
        yield* locations.upsert(
          makeLocation({ id: "list-same-02", title: "Tiebreak Park" }),
        );
        yield* locations.upsert(
          makeLocation({ id: "list-same-01", title: "Tiebreak Park" }),
        );

        const all = yield* locations.list(Option.none());
        const titles = all.map((location) => location.title);

        expect(all.length).toBeGreaterThanOrEqual(5);
        expect(titles).toEqual(titles.toSorted());

        const tiebreak = all
          .filter((location) => location.title === "Tiebreak Park")
          .map((location) => location.id);
        expect(tiebreak).toEqual(["list-same-01", "list-same-02"]);
      }),
    );

    it.effect(
      "keeps saved Locations unique, ordered and private to each User",
      () =>
        Effect.gen(function* () {
          const locations = yield* Locations;
          const alice = UserId.make(testId(1));
          const bob = UserId.make(testId(2));
          yield* insertUsers([{ id: alice }, { id: bob }]);
          const west = yield* locations.upsert(
            makeLocation({ id: "saved-west01", title: "West" }),
          );
          const east = yield* locations.upsert(
            makeLocation({ id: "saved-east01", title: "East" }),
          );

          yield* Effect.all(
            [locations.save(alice, west.id), locations.save(alice, west.id)],
            { concurrency: "unbounded" },
          );
          yield* locations.save(alice, east.id);
          expect(yield* locations.listSaved(alice)).toEqual([east, west]);
          expect(yield* locations.listSaved(bob)).toEqual([]);

          yield* locations.save(bob, west.id);
          yield* locations.unsave(alice, west.id);
          yield* locations.unsave(alice, west.id);
          expect(yield* locations.listSaved(alice)).toEqual([east]);
          expect(yield* locations.listSaved(bob)).toEqual([west]);

          expect(yield* locations.get(east.id, Option.none())).toEqual({
            ...east,
            viewer: Option.none(),
          });
          expect(yield* locations.get(east.id, Option.some(alice))).toEqual({
            ...east,
            viewer: Option.some({ userId: alice, saved: true }),
          });
          expect(yield* locations.get(east.id, Option.some(bob))).toEqual({
            ...east,
            viewer: Option.some({ userId: bob, saved: false }),
          });
          expect(yield* locations.list(Option.some(alice))).toEqual(
            expect.arrayContaining([
              { ...east, viewer: Option.some({ userId: alice, saved: true }) },
              { ...west, viewer: Option.some({ userId: alice, saved: false }) },
            ]),
          );
        }),
    );

    it.effect(
      "removes saved pairs when either the User or Location is deleted",
      () =>
        Effect.gen(function* () {
          const database = yield* Database;
          const users = yield* Users;
          const locations = yield* Locations;
          const userId = UserId.make(testId(3));
          yield* insertUsers([{ id: userId }]);
          const location = yield* locations.upsert(
            makeLocation({ id: "saved-drop01" }),
          );

          yield* locations.save(userId, location.id);
          yield* users.remove(userId);
          expect(
            yield* database.$count(
              savedLocationsTable,
              eq(savedLocationsTable.userId, userId),
            ),
          ).toBe(0);

          yield* insertUsers([{ id: userId }]);
          yield* locations.save(userId, location.id);
          yield* database
            .delete(locationsTable)
            .where(eq(locationsTable.id, location.id));
          expect(
            yield* database.$count(
              savedLocationsTable,
              eq(savedLocationsTable.locationId, location.id),
            ),
          ).toBe(0);
        }),
    );

    it.effect("rejects a save for a missing Location", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const userId = UserId.make(testId(4));
        const locationId = LocationId.make("missing-id01");
        yield* insertUsers([{ id: userId }]);

        const error = yield* locations
          .save(userId, locationId)
          .pipe(Effect.flip);
        expect(error).toMatchObject({ _tag: "LocationNotFound", locationId });
      }),
    );

    it.effect("preserves the database error when the User is missing", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const location = yield* locations.upsert(
          makeLocation({ id: "saved-user01" }),
        );

        const error = yield* locations
          .save(UserId.make(testId(99)), location.id)
          .pipe(Effect.flip);
        expect(error._tag).toBe("EffectDrizzleQueryError");
      }),
    );

    it.effect("fails with LocationNotFound for a missing id", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const locationId = LocationId.make("missing-id01");
        const error = yield* locations
          .get(locationId, Option.none())
          .pipe(Effect.flip);

        expect(error).toMatchObject({
          _tag: "LocationNotFound",
          locationId,
        });
      }),
    );

    it.effect("rejects an invalid timezone stored in the database", () =>
      Effect.gen(function* () {
        const locations = yield* Locations;
        const database = yield* Database;

        yield* database.insert(locationsTable).values({
          ...BASE,
          id: "invalid-tz01",
          title: "Invalid Timezone Park",
          timezone: "Not/AZone",
        });

        const error = yield* locations
          .get(LocationId.make("invalid-tz01"), Option.none())
          .pipe(Effect.flip);

        expect(error).toMatchObject({ _tag: "SchemaError" });
      }),
    );
  });
});
