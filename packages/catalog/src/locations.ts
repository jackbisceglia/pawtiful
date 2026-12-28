import type { LocationCatalogInput, LocationInput } from "./schema.js";

const Brookline = {
  city: "Brookline",
  region: "MA",
  country: "US",
  timezone: "America/New_York",
} as const;

export const LocationEntries = {
  GriggsPark: {
    ...Brookline,
    id: "71P7DywiePQt",
    title: "Griggs Park",
    address: "33 Griggs Road",
    zip: "02446",
    latitude: 42.3389,
    longitude: -71.1266,
  },
} as const satisfies Record<string, LocationInput>;

export const CatalogLocations: LocationCatalogInput =
  Object.values(LocationEntries);
