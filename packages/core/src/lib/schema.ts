import { DateTime, Option, Schema } from "effect";

export const withoutNullBytes = Schema.isPattern(/^[^\0]*$/, {
  message: "Text cannot contain null bytes",
});

const HttpsPhoto = Schema.String.check(
  withoutNullBytes,
  Schema.isPattern(/^https:\/\/\S+$/i),
  Schema.makeFilter((value: string) => URL.canParse(value)),
);

const InlinePhoto = Schema.TemplateLiteral([
  "data:image/",
  Schema.Literals(["png", "jpeg", "jpg", "webp", "avif"]),
  ";base64,",
  Schema.NonEmptyString.check(Schema.isBase64()),
]);

export type PhotoUrl = typeof PhotoUrl.Type;
export const PhotoUrl = Schema.String.check(Schema.isMaxLength(1_500_000)).pipe(
  Schema.decodeTo(Schema.Union([HttpsPhoto, InlinePhoto])),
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
