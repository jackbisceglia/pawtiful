import { Schema } from "effect";

import { EventWithVisits } from "../../visits/contract/schema.js";
import { Location } from "./schema.js";

export type LocationWithSchedule = typeof LocationWithSchedule.Type;
export const LocationWithSchedule = Schema.Struct({
  ...Location.fields,
  schedule: Schema.Array(EventWithVisits),
});
