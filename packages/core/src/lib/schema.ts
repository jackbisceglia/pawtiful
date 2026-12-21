import { DateTime, Schema } from "effect";
import * as SchemaTransformation from "effect/SchemaTransformation";

export const fromTrimmedString = <S extends Schema.Codec<string, string>>(
  target: S,
) =>
  Schema.String.pipe(
    Schema.decode(SchemaTransformation.trim()),
    Schema.decodeTo(target),
  );

const HTTPS_URL_PATTERN = /^https:\/\/\S+$/i;
const BASE64_IMAGE_DATA_URI_PATTERN =
  /^data:image\/(?:png|jpeg|jpg|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_PHOTO_LENGTH = 1_500_000;

/** A photo supplied as an HTTPS URL or a base64 image data URI, up to 1,500,000 characters. */
export type PhotoUrl = typeof PhotoUrl.Type;
export const PhotoUrl = Schema.String.check(
  Schema.isMaxLength(MAX_PHOTO_LENGTH),
  Schema.makeFilter(
    (value: string) =>
      HTTPS_URL_PATTERN.test(value) ||
      BASE64_IMAGE_DATA_URI_PATTERN.test(value) ||
      "Photo must be an https:// URL or base64 image data URI",
  ),
).pipe(Schema.brand("PhotoUrl"));

export const HALF_HOUR_MILLIS = 30 * 60 * 1000;

export const isHalfHourBoundary = Schema.makeFilter(
  (dt: DateTime.Utc) =>
    DateTime.toEpochMillis(dt) % HALF_HOUR_MILLIS === 0 ||
    "Timestamp must fall on a 30-minute boundary (:00, :30)",
);

export type HalfHourUtc = typeof HalfHourUtcFromString.Type;
export const HalfHourUtcFromString = Schema.DateTimeUtcFromString.check(
  isHalfHourBoundary,
);

export const floorToHalfHour = (now: DateTime.DateTime): DateTime.Utc =>
  DateTime.makeUnsafe(
    Math.floor(DateTime.toEpochMillis(now) / HALF_HOUR_MILLIS) *
      HALF_HOUR_MILLIS,
  );
