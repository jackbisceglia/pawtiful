import { DateTime, Option, Schema } from "effect";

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

/** A calendar date at a Location, such as 2026-12-18. */
export type Day = typeof Day.Type;
export const Day = Schema.String.check(
  Schema.isPattern(/^(?!0000)\d{4}-\d{2}-\d{2}$/, {
    message: "Day must use YYYY-MM-DD with a year from 0001 to 9999",
  }),
  Schema.makeFilter(
    (value) =>
      Option.exists(
        DateTime.make(value),
        (date) => DateTime.formatIsoDateUtc(date) === value,
      ) || "Day must be a valid calendar date",
  ),
).pipe(Schema.brand("Day"));

export const HALF_HOUR_MILLIS = 30 * 60 * 1000;

export const isHalfHourBoundary = Schema.makeFilter(
  (dt: DateTime.Utc) =>
    DateTime.toEpochMillis(dt) % HALF_HOUR_MILLIS === 0 ||
    "Timestamp must fall on a 30-minute boundary (:00, :30)",
);

const ZonedTime = Schema.String.check(
  Schema.isPattern(
    /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/,
    { message: "Expected an ISO time with a timezone" },
  ),
);

export type HalfHourUtc = typeof HalfHourUtcFromString.Type;
export const HalfHourUtcFromString = Schema.String.pipe(
  Schema.decodeTo(Schema.TemplateLiteral([Day, "T", ZonedTime])),
  Schema.decodeTo(Schema.DateTimeUtcFromString),
).check(isHalfHourBoundary);

export const floorToHalfHour = (now: DateTime.DateTime): DateTime.Utc =>
  DateTime.makeUnsafe(
    Math.floor(DateTime.toEpochMillis(now) / HALF_HOUR_MILLIS) *
      HALF_HOUR_MILLIS,
  );
