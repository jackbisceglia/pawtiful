import type { LocationCatalogInput, LocationInput } from "./schema.js";
import { MA } from "./towns.js";
import { withTown } from "./utils.js";

export const Locations: LocationCatalogInput = Object.values({
  GriggsPark: withTown(MA.Brookline, {
    id: "71P7DywiePQt",
    title: "Griggs Park",
    address: "33 Griggs Road",
    zip: "02446",
    latitude: 42.3389,
    longitude: -71.1266,
  }),
} as const satisfies Record<string, LocationInput>);
