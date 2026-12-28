import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { CatalogLocations, LocationCatalog, LocationEntries } from "../index.js";

it.effect("validates the catalog and includes Griggs Park", () =>
  Effect.gen(function* () {
    const entries = yield* Schema.decodeEffect(LocationCatalog)(
      CatalogLocations,
    );
    expect(entries).toContainEqual(
      expect.objectContaining({
        id: LocationEntries.GriggsPark.id,
        title: "Griggs Park",
      }),
    );
  }),
);

it.effect("rejects two Locations with the same ID", () =>
  Effect.gen(function* () {
    const error = yield* Effect.flip(
      Schema.decodeEffect(LocationCatalog)([
        LocationEntries.GriggsPark,
        { ...LocationEntries.GriggsPark, title: "Another Park" },
      ]),
    );
    expect(error.message).toContain("Location IDs must be unique");
  }),
);
