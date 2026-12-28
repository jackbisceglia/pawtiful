import { withState } from "./utils.js";

const Massachusetts = {
  region: "MA",
  country: "US",
  timezone: "America/New_York",
} as const;

export const MA = {
  Brookline: withState(Massachusetts, { city: "Brookline" }),
} as const;
