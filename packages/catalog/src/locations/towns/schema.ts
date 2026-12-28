import { LocationInsert } from "@pawtiful/core/modules/locations/contract/schema";
import { Struct } from "effect";

export type Town = typeof Town.Type;
export const Town = LocationInsert.mapFields(
  Struct.pick(["city", "region", "country", "timezone"]),
);

export type TownInput = typeof Town.Encoded;
