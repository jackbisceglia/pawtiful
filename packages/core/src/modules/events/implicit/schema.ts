import { Schema } from "effect";

export const ImplicitEventDetails = Schema.TaggedStruct("implicit", {});
export type ImplicitEventDetails = typeof ImplicitEventDetails.Type;
