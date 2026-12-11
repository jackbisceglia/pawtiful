import { Schema } from "effect";

/** Ownerless 15-minute slot, created and removed with its Visits. */
export type ImplicitEventDetails = typeof ImplicitEventDetails.Type;
export const ImplicitEventDetails = Schema.TaggedStruct("implicit", {});
