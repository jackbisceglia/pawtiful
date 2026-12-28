import type { TownInput } from "./schema.js";

const MA = {
  region: "MA",
  country: "US",
  timezone: "America/New_York",
} as const;

export const Brookline = {
  ...MA,
  city: "Brookline",
} as const satisfies TownInput;
