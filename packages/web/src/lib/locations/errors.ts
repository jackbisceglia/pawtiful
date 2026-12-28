import { Schema } from "effect";

export type LocationRequestError = typeof LocationRequestError.Type;
export const LocationRequestError = Schema.Literals(["AccessDenied", "Unavailable"]);
