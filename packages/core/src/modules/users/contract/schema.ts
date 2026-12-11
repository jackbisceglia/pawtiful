import { Schema, Struct } from "effect";
import * as SchemaTransformation from "effect/SchemaTransformation";

import { Id } from "../../../lib/id/service.js";
import { fromTrimmedString, PhotoUrl } from "../../../lib/schema.js";

export type UserId = typeof UserId.Type;
export const UserId = Id.SchemaBranded("UserId");

export type EmailAddress = typeof EmailAddress.Type;
export const EmailAddress = Schema.String.check(
  Schema.isPattern(/^[^@\sA-Z]+@[^@\sA-Z]+\.[^@\sA-Z]+$/, {
    identifier: "EmailAddress",
    description: "a lowercase email address",
  }),
).pipe(Schema.brand("EmailAddress"));

/** Trims and lowercases raw input before validating it as an `EmailAddress`. */
export const EmailAddressFromString = Schema.String.pipe(
  Schema.decode(
    SchemaTransformation.composeTransformation(
      SchemaTransformation.trim(),
      SchemaTransformation.toLowerCase(),
    ),
  ),
  Schema.decodeTo(EmailAddress),
);

export type DisplayName = typeof DisplayName.Type;
export const DisplayName = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(80),
).pipe(Schema.brand("DisplayName"));

export type User = typeof User.Type;
export const User = Schema.Struct({
  id: UserId,
  email: EmailAddress,
  emailVerified: Schema.Boolean,
  displayName: DisplayName,
  photo: Schema.NullOr(PhotoUrl),
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

/** Public read projection for unauthenticated schedule views (omits PII/auth fields). */
export type PublicUser = typeof PublicUser.Type;
export const PublicUser = User.mapFields(
  Struct.pick(["id", "displayName", "photo"]),
);

export type UserInsert = typeof UserInsert.Type;
export const UserInsert = Schema.Struct({
  id: UserId,
  email: EmailAddress,
  displayName: DisplayName,
  emailVerified: Schema.optional(Schema.Boolean),
  photo: Schema.optional(Schema.NullOr(PhotoUrl)),
});

export type CreateUserInput = typeof CreateUserInput.Type;
export const CreateUserInput = Schema.Struct({
  email: EmailAddressFromString,
  displayName: fromTrimmedString(DisplayName),
  emailVerified: Schema.optional(Schema.Boolean),
  photo: Schema.optional(Schema.NullOr(PhotoUrl)),
});

export type UpdateUserInput = typeof UpdateUserInput.Type;
export const UpdateUserInput = Schema.Struct({
  displayName: Schema.optional(fromTrimmedString(DisplayName)),
  photo: Schema.optional(Schema.NullOr(PhotoUrl)),
});
