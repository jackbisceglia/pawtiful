import { Schema } from "effect";

import { EmailAddress, UserId } from "./schema.js";

export class UserAlreadyExists extends Schema.TaggedError<
  UserAlreadyExists,
  { readonly brand: unique symbol }
>()("UserAlreadyExists", { email: EmailAddress }) {}

export class UserNotFound extends Schema.TaggedError<
  UserNotFound,
  { readonly brand: unique symbol }
>()("UserNotFound", {
  key: Schema.Literals(["id", "email"]),
  value: Schema.String,
}) {}

export class UserArchived extends Schema.TaggedError<
  UserArchived,
  { readonly brand: unique symbol }
>()("UserArchived", { userId: UserId }) {}
