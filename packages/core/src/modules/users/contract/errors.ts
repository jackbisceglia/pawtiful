import { Schema } from "effect";

import { UserId } from "./schema.js";

export class UserNotFound extends Schema.TaggedError<
  UserNotFound,
  { readonly brand: unique symbol }
>()("UserNotFound", {
  userId: UserId,
}) {}
