import { withState } from "./utils.js";

const Massachusetts = {
  region: "MA",
  country: "US",
  timezone: "America/New_York",
} as const;

export const Brookline = withState(Massachusetts, { city: "Brookline" });
