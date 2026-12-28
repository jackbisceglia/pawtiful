import type { LocationInsert } from "@pawtiful/core/modules/locations/contract/schema";

// https://www.register.brooklinerec.com/brookline/facilities
export const GRIGGS_PARK = {
  // Keep this ID stable across reseeds so printed QR codes still work.
  id: "griggs-park1",
  title: "Griggs Park",
  address: "33 Griggs Road",
  city: "Brookline",
  region: "MA",
  zip: "02446",
  country: "US",
  latitude: 42.3389,
  longitude: -71.1266,
  timezone: "America/New_York",
} satisfies typeof LocationInsert.Encoded;

export const LocationCatalog: readonly (typeof LocationInsert.Encoded)[] = [
  GRIGGS_PARK,
];
