import { expect, it } from "@effect/vitest";
import { Effect, Schema } from "effect";

import { GriggsPark, LocationCatalog, Locations } from "../index.js";

const decodeLocationCatalog = Schema.decodeEffect(LocationCatalog);

it.effect("validates the catalog and preserves the Griggs Park link", () =>
  Effect.gen(function* () {
    const entries = yield* decodeLocationCatalog(Locations);
    expect(entries).toContainEqual(
      expect.objectContaining({ id: "griggs-park1", title: "Griggs Park" }),
    );
  }),
);

it.effect("rejects two Locations with the same ID", () =>
  Effect.gen(function* () {
    const error = yield* decodeLocationCatalog([
      GriggsPark,
      { ...GriggsPark, title: "Another Park" },
    ]).pipe(Effect.flip);
    expect(error.message).toContain("Location IDs must be unique");
  }),
);
