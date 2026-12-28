import { Schema } from "effect";

import { LocationInsert } from "../contract/schema.js";

// https://www.register.brooklinerec.com/brookline/facilities
export const GRIGGS_PARK: LocationInsert = Schema.decodeSync(LocationInsert)({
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
});

export const SEED_LOCATIONS: readonly LocationInsert[] = [GRIGGS_PARK];
