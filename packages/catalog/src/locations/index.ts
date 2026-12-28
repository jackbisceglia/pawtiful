import type { LocationCatalogInput, LocationInput } from "../schema.js";
import * as MA from "./towns/ma.js";
import type { TownInput } from "./towns/schema.js";

type LocationDetails = Omit<LocationInput, keyof TownInput | "address"> & {
  readonly address?: LocationInput["address"];
};

const withTown = <const T extends TownInput, const D extends LocationDetails>(
  town: T,
  location: D,
) => ({
  ...town,
  ...location,
  address: location.address ?? null,
});

export const LocationEntries = {
  GriggsPark: withTown(MA.Brookline, {
    id: "71P7DywiePQt",
    title: "Griggs Park",
    address: "33 Griggs Road",
    zip: "02446",
    latitude: 42.3389,
    longitude: -71.1266,
  }),
} as const satisfies Record<string, LocationInput>;

export const CatalogLocations: LocationCatalogInput =
  Object.values(LocationEntries);
