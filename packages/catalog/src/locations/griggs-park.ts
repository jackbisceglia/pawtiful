import type { LocationInsert } from "@pawtiful/core/modules/locations/contract/schema";

export const GriggsPark = {
  id: "71P7DywiePQt",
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
