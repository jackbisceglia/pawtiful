import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Schema } from "effect";

export type User = typeof User.Type;
export const User = Schema.Struct({
  id: UserId,
  name: Schema.String,
  email: Schema.String,
});

export type Password = typeof Password.Type;
export const Password = Schema.Redacted(Schema.String);

export type SignInCredentials = typeof SignInCredentials.Type;
export const SignInCredentials = Schema.Struct({
  email: Schema.String,
  password: Password,
});

export type SignUpCredentials = typeof SignUpCredentials.Type;
export const SignUpCredentials = Schema.Struct({
  name: Schema.String,
  email: Schema.String,
  password: Password,
});
