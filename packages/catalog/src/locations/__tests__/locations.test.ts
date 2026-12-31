import { expect, it } from "@effect/vitest";
import { Array, Effect, Option, Schema } from "effect";

import { Locations } from "../index.js";
import { LocationCatalog, Town } from "../schema.js";
import { withState, withTown } from "../utils.js";

const griggsLocationId = "71P7DywiePQt";
const griggs = Option.getOrThrow(
  Array.findFirst(Locations, (location) => location.id === griggsLocationId),
);

it.effect("validates the catalog and includes Griggs Park", () =>
  Effect.gen(function* () {
    const entries = yield* Schema.decodeEffect(LocationCatalog, {
      onExcessProperty: "error",
    })(Locations);
    expect(entries).toContainEqual(
      expect.objectContaining({
        id: griggsLocationId,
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
    yield* Schema.decodeEffect(LocationCatalog, {
      onExcessProperty: "error",
    })([location]);
  }),
);

it.effect("rejects a Location with an unknown property", () =>
  Effect.gen(function* () {
    const location = { ...griggs, adress: "33 Griggs Road" };
    const error = yield* Effect.flip(
      Schema.decodeEffect(LocationCatalog, { onExcessProperty: "error" })([
        location,
      ]),
    );
    expect(error.message).toContain("adress");
  }),
);

it.effect("rejects two Locations with the same ID", () =>
  Effect.gen(function* () {
    const error = yield* Effect.flip(
      Schema.decodeEffect(LocationCatalog, { onExcessProperty: "error" })([
        griggs,
        { ...griggs, title: "Another Park" },
      ]),
    );
    expect(error.message).toContain("Location IDs must be unique");
  }),
);
