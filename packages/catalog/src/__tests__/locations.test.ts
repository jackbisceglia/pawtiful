import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { CatalogLocations, LocationEntries } from "../locations/index.js";
import { Town } from "../locations/towns/schema.js";
import { withState, withTown } from "../locations/towns/utils.js";
import { LocationCatalog } from "../schema.js";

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

it.effect("builds valid Towns and Locations with optional addresses", () =>
  Effect.gen(function* () {
    const town = withState(
      { region: "IN", country: "US" },
      { city: "Indianapolis", timezone: "America/Indiana/Indianapolis" },
    );
    const decodedTown = yield* Schema.decodeEffect(Town)(town);
    expect(decodedTown.city).toBe("Indianapolis");

    const location = withTown(town, {
      id: "AbCdEfGh1234",
      title: "Broad Ripple Park",
      zip: "46220",
      latitude: 39.8732,
      longitude: -86.1319,
    });
    expect(location.address).toBeNull();
    yield* Schema.decodeEffect(LocationCatalog)([location]);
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
