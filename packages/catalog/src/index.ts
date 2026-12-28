import { LocationInsert } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Schema } from "effect";

import { GriggsPark } from "./locations/griggs-park.js";

export { GriggsPark };

export const LocationCatalog = Schema.Array(LocationInsert).check(
  Schema.makeFilter((entries) => {
    const ids = Array.map(entries, (entry) => entry.id);
    return new Set(ids).size === ids.length || "Location IDs must be unique";
  }),
);

export const Locations: typeof LocationCatalog.Encoded = [GriggsPark];
