import { Schema, SchemaTransformation, Struct } from "effect";

import { Id } from "../../../lib/id/service.js";
import { PhotoInput, PhotoUrl, withoutNullBytes } from "../../../lib/schema.js";
import { UserId } from "../../users/contract/schema.js";

export const MAX_ACTIVE_GUESTS_PER_USER = 10;

export type GuestId = typeof GuestId.Type;
export const GuestId = Id.SchemaBranded("GuestId");

export type GuestName = typeof GuestName.Type;
export const GuestName = Schema.String.check(
  Schema.isTrimmed(),
  withoutNullBytes,
  Schema.isMinLength(1),
  Schema.isMaxLength(80),
).pipe(Schema.brand("GuestName"));

export const GuestNameFromString = Schema.String.pipe(
  Schema.decode(SchemaTransformation.trim()),
  Schema.decodeTo(GuestName),
);

export type Guest = typeof Guest.Type;
export const Guest = Schema.Struct({
  id: GuestId,
  userId: UserId,
  name: GuestName,
  photo: PhotoUrl,
  archivedAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

export type PublicGuest = typeof PublicGuest.Type;
export const PublicGuest = Guest.mapFields(
  Struct.pick(["id", "name", "photo"]),
);

export type GuestInsert = typeof GuestInsert.Type;
export const GuestInsert = Schema.Struct({
  id: GuestId,
  userId: UserId,
  name: GuestName,
  photo: PhotoUrl,
});

export type CreateGuestInput = typeof CreateGuestInput.Type;
export const CreateGuestInput = Schema.Struct({
  name: GuestNameFromString,
  photo: PhotoInput,
});

export type UpdateGuestInput = typeof UpdateGuestInput.Type;
export const UpdateGuestInput = Schema.Struct({
  name: Schema.optional(GuestNameFromString),
  photo: Schema.optional(PhotoInput),
});
