import { DateTime, Schema } from "effect";
import * as SchemaTransformation from "effect/SchemaTransformation";

/** Trims incoming raw string inputs before validating against a branded string schema. */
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
/** ~1 MB decoded image cap for inline base64 photos. */
const MAX_PHOTO_LENGTH = 1_500_000;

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

/** Length of one schedule slot. Event start times snap to this grid in UTC. */
export const QUARTER_HOUR_MILLIS = 15 * 60 * 1000;

export const isQuarterHourBoundary = Schema.makeFilter(
  (dt: DateTime.Utc) =>
    DateTime.toEpochMillis(dt) % QUARTER_HOUR_MILLIS === 0 ||
    "Timestamp must fall on a 15-minute boundary (:00, :15, :30, :45)",
);

export type QuarterHourUtc = typeof QuarterHourUtcFromString.Type;
export const QuarterHourUtcFromString = Schema.DateTimeUtcFromString.check(
  isQuarterHourBoundary,
);

/** Start of the 15-minute slot containing `now` (e.g. 17:07 -> 17:00). */
export const floorToQuarterHour = (now: DateTime.DateTime): DateTime.Utc =>
  DateTime.makeUnsafe(
    Math.floor(DateTime.toEpochMillis(now) / QUARTER_HOUR_MILLIS) *
      QUARTER_HOUR_MILLIS,
  );
