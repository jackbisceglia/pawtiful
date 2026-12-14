import { Schema } from "effect";

export type ImplicitEventDetails = typeof ImplicitEventDetails.Type;
export const ImplicitEventDetails = Schema.TaggedStruct("implicit", {});
