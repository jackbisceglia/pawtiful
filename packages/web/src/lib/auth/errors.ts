import { Schema } from "effect";

export class InvalidCredentials extends Schema.TaggedError<
  InvalidCredentials,
  { readonly brand: unique symbol }
>()("InvalidCredentials", {}) {
  override readonly message = "Check your email and password and try again.";
}

export class EmailTaken extends Schema.TaggedError<
  EmailTaken,
  { readonly brand: unique symbol }
>()("EmailTaken", {}) {
  override readonly message = "An account already uses this email. Try signing in.";
}

export class CookiesBlocked extends Schema.TaggedError<
  CookiesBlocked,
  { readonly brand: unique symbol }
>()("CookiesBlocked", {}) {
  override readonly message = "We couldn’t restore your session. Allow cookies and try again.";
}

export class TooManyAttempts extends Schema.TaggedError<
  TooManyAttempts,
  { readonly brand: unique symbol }
>()("TooManyAttempts", {}) {
  override readonly message = "Too many attempts. Wait a minute and try again.";
}

export class AuthRejected extends Schema.TaggedError<
  AuthRejected,
  { readonly brand: unique symbol }
>()("AuthRejected", { code: Schema.optional(Schema.String), cause: Schema.Defect() }) {
  override readonly message = "We couldn’t complete that request. Check your details and try again.";
}

export class AuthUnavailable extends Schema.TaggedError<
  AuthUnavailable,
  { readonly brand: unique symbol }
>()("AuthUnavailable", { cause: Schema.Defect() }) {
  override readonly message = "We couldn’t reach Pawtiful. Please try again.";
}

export type RequestError = typeof RequestError.Type;
export const RequestError = Schema.Union([TooManyAttempts, AuthRejected, AuthUnavailable]);

export type SignInError = typeof SignInError.Type;
export const SignInError = Schema.Union([RequestError, InvalidCredentials, CookiesBlocked]);

export type SignUpError = typeof SignUpError.Type;
export const SignUpError = Schema.Union([RequestError, EmailTaken, CookiesBlocked]);
