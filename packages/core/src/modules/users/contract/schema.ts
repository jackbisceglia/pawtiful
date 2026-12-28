import { Schema, SchemaTransformation, Struct } from "effect";

import { Id } from "../../../lib/id/service.js";
import { PhotoInput, PhotoUrl, withoutNullBytes } from "../../../lib/schema.js";

export type UserId = typeof UserId.Type;
export const UserId = Id.SchemaBranded("UserId");

// Better Auth rejects addresses outside this pattern, so accepting more would only fail later.
const emailPattern =
  /^(?:[a-z0-9_'+-]+\.)*[a-z0-9_'+-]*[a-z0-9_+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/;

export type EmailAddress = typeof EmailAddress.Type;
export const EmailAddress = Schema.String.check(
  Schema.isPattern(emailPattern, {
    identifier: "EmailAddress",
    description: "a lowercase email address",
    message: "Email must be a valid address",
  }),
).pipe(Schema.brand("EmailAddress"));

export const EmailAddressFromString = Schema.String.pipe(
  Schema.decode(SchemaTransformation.toLowerCase()),
  Schema.decodeTo(EmailAddress),
);

// Existing Users may have longer addresses. Only limit new registrations.
export const RegistrationEmail = EmailAddressFromString.check(
  Schema.isMaxLength(254, { message: "Email must be at most 254 characters" }),
);

export type DisplayName = typeof DisplayName.Type;
export const DisplayName = Schema.String.check(
  Schema.isTrimmed(),
  withoutNullBytes,
  Schema.isMinLength(1),
  Schema.isMaxLength(80, { message: "Name must be at most 80 characters" }),
).pipe(Schema.brand("DisplayName"));

export const DisplayNameFromString = Schema.String.pipe(
  Schema.decode(SchemaTransformation.trim()),
  Schema.decodeTo(DisplayName),
);

export type User = typeof User.Type;
export const User = Schema.Struct({
  id: UserId,
  email: EmailAddress,
  emailVerified: Schema.Boolean,
  displayName: DisplayName,
  photo: Schema.NullOr(PhotoUrl),
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

export type PublicUser = typeof PublicUser.Type;
export const PublicUser = User.mapFields(
  Struct.pick(["id", "displayName", "photo"]),
);

export type UpdateUserInput = typeof UpdateUserInput.Type;
export const UpdateUserInput = Schema.Struct({
  displayName: Schema.optional(DisplayNameFromString),
  photo: Schema.optional(Schema.NullOr(PhotoInput)),
});
