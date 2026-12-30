import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";

import type { LocationPreview } from "./preview.js";

export const MockLocations: readonly LocationPreview[] = [
  {
    id: LocationId.make("griggs-park1"),
    name: "Griggs Park",
    art: "tree",
    address: "3 Griggs Rd, Brookline, MA",
  },
  {
    id: LocationId.make("corey-hill01"),
    name: "Corey Hill",
    art: "hill",
    address: "Summit Ave, Brookline, MA",
  },
  {
    id: LocationId.make("larz-anders1"),
    name: "Larz Anderson Park",
    art: "pond",
    address: "Goddard Ave, Brookline, MA",
  },
];
