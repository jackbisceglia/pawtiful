import { LocationInsert } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, HashSet, Schema, Struct } from "effect";

export type Town = typeof Town.Type;
export const Town = LocationInsert.mapFields(
  Struct.pick(["city", "region", "country", "timezone"]),
);
export type TownInput = typeof Town.Encoded;

export type LocationCatalog = typeof LocationCatalog.Type;
export const LocationCatalog = Schema.Array(LocationInsert).check(
  Schema.makeFilter((locations) => {
    const ids = HashSet.fromIterable(
      Array.map(locations, (location) => location.id),
    );
    return (
      HashSet.size(ids) === locations.length || "Location IDs must be unique"
    );
  }),
);
export type LocationCatalogInput = typeof LocationCatalog.Encoded;
export type LocationInput = LocationCatalogInput[number];
