import { DateTime, Option, Schema } from "effect";

export const withoutNullBytes = Schema.isPattern(/^[^\0]*$/, {
  message: "Text cannot contain null bytes",
});

const PhotoString = Schema.String.check(Schema.isMaxLength(1_500_000));
const HttpsPhoto = Schema.String.check(Schema.isPattern(/^https:\/\/\S+$/i));
const ImageType = Schema.Literals(["png", "jpeg", "jpg", "webp", "avif"]);
const imageData = (payload: Schema.Codec<string>) =>
  Schema.TemplateLiteral(["data:image/", ImageType, ";base64,", payload]);

// Existing photos may have incomplete base64 padding or an unparseable URL.
const StoredPhoto = Schema.Union([
  HttpsPhoto,
  imageData(Schema.String.check(Schema.isPattern(/^[A-Za-z0-9+/]+={0,2}$/))),
]);

const NewPhoto = Schema.Union([
  HttpsPhoto.check(
    withoutNullBytes,
    Schema.makeFilter((value: string) => URL.canParse(value)),
  ),
  imageData(Schema.NonEmptyString.check(Schema.isBase64())),
]);

export type PhotoUrl = typeof PhotoUrl.Type;
export const PhotoUrl = PhotoString.pipe(
  Schema.decodeTo(StoredPhoto),
  Schema.brand("PhotoUrl"),
);

export const PhotoInput = PhotoString.pipe(
  Schema.decodeTo(NewPhoto),
  Schema.brand("PhotoUrl"),
);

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

export type HalfHourUtc = typeof HalfHourUtcFromString.Type;
export const HalfHourUtcFromString =
  Schema.DateTimeUtcFromString.check(isHalfHourBoundary);

export const floorToHalfHour = (now: DateTime.DateTime): DateTime.Utc =>
  DateTime.makeUnsafe(
    Math.floor(DateTime.toEpochMillis(now) / HALF_HOUR_MILLIS) *
      HALF_HOUR_MILLIS,
  );
