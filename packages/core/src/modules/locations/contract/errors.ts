import { Schema } from "effect";

import { LocationId } from "./schema.js";

export class LocationNotFound extends Schema.TaggedError<
  LocationNotFound,
  { readonly brand: unique symbol }
>()("LocationNotFound", { locationId: LocationId }) {}
