import { Array } from "effect";

import { pack, ramp } from "./dither.js";

/** The dogs' coats in the light of a winter dusk. */
const Coats = {
  golden: ramp("#4E2F33", "#7F4E35", "#B27740", "#DDA45C", "#FBD591"),
  white: ramp("#6F6E9A", "#B3A9C4", "#E2D6DA", "#F8ECE4", "#FFFAF2"),
};

/** The park in the hero. */
export const Winter = {
  sky: ramp("#1B2A5E", "#233678", "#36468E", "#57589C", "#8570A5", "#B98CA6", "#E0ADA3", "#F4CFA9"),
  cloud: ramp("#4F5596", "#7A6CA4", "#B088A8", "#DFABA4"),
  ridge: ramp("#39406F", "#4A4C7B", "#615D8A", "#7C7299"),
  pine: ramp("#121F3A", "#1C3449", "#2F4F60", "#7E93B8", "#DCE1EE"),
  bark: ramp("#1A1A2E", "#2C2840", "#4C4058", "#8A7A8C"),
  wall: ramp("#2B3050", "#434866", "#636784", "#A9AFCB", "#EDEBF0"),
  ground: ramp("#5A6BA6", "#7E8DBE", "#A5B0D3", "#C9CDE2", "#E8E2E8", "#FBEFE4"),
  brick: ramp("#341A2E", "#532739", "#733744", "#8F4D4F"),
  clapboards: [
    ramp("#50567F", "#70749A", "#9A99B4", "#C6BFCB"),
    ramp("#323F63", "#465579", "#5F6E8E", "#8089A2"),
    ramp("#594B5C", "#7A6469", "#9F8377", "#C3A488"),
  ],
  trim: ramp("#5D6390", "#8E90B2", "#C2BFD0", "#EFE8E6"),
  roof: ramp("#A5B0D3", "#C9CDE2", "#EDE9EE"),
  window: ramp("#C9832F", "#F0B24A", "#FFDE8C"),
  trolley: ramp("#0B2B2D", "#123F3A", "#1B574B", "#34705C"),
  flakes: Array.map(["#FFFFFF", "#E8E9F5", "#C9D0EA"], pack),
  collar: ramp("#3057B7", "#6083CC", "#BFCDEC"),
  ...Coats,
} as const;

// A sunset would draw attention away from the text and toward the horizon.
/** The night sky over the app, from overhead down to the horizon. */
export const Night = ramp("#1B2A5E", "#233678", "#29499A", "#3057B7", "#4A6FC4", "#6C8CD1", "#93A9DD", "#B5C4E8", "#D3DDF2");

/** The sky in the footer, around the brand cobalt. White text needs its palest step to stay this dark. */
export const Fall = {
  sky: ramp("#213A84", "#294A9F", "#3057B7", "#3D63BE", "#4A6FC4"),
  cloud: ramp("#8FA3D2", "#C3C6D8", "#EBDCCB", "#FBEBCF"),
  bird: pack("#1B2548"),
  leaves: Array.map(["#B93426", "#E2672E", "#F0A33A", "#F7CF5E"], pack),
} as const;

export type Coat = keyof typeof Coats;
