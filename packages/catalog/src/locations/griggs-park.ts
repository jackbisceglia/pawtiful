import type { LocationInsert } from "@pawtiful/core/modules/locations/contract/schema";

// https://www.register.brooklinerec.com/brookline/facilities
export const GriggsPark = {
  // Keep this ID stable across deploys so printed QR codes still work.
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
