import { Schema } from "effect";

import { DisplayId } from "../../../lib/display-id/service.js";
import { UserId } from "../../users/contract/schema.js";

export type LocationId = typeof LocationId.Type;
export const LocationId = DisplayId.SchemaBranded("LocationId");

export type LocationTitle = typeof LocationTitle.Type;
export const LocationTitle = Schema.String.check(
  Schema.isTrimmed(),
  Schema.isMinLength(1),
  Schema.isMaxLength(120),
).pipe(Schema.brand("LocationTitle"));

const boundedText = (maxLength: number) =>
  Schema.String.check(
    Schema.isTrimmed(),
    Schema.isMinLength(1),
    Schema.isMaxLength(maxLength),
  );

export type LocationAddress = typeof LocationAddress.Type;
export const LocationAddress = boundedText(160);

export type LocationCity = typeof LocationCity.Type;
export const LocationCity = boundedText(100);

export type LocationRegion = typeof LocationRegion.Type;
export const LocationRegion = boundedText(100);

export type ZipCode = typeof ZipCode.Type;
export const ZipCode = boundedText(20).pipe(Schema.brand("ZipCode"));

export type CountryCode = typeof CountryCode.Type;
export const CountryCode = Schema.String.check(
  Schema.isPattern(/^[A-Z]{2}$/, {
    identifier: "CountryCode",
    description: "ISO 3166-1 alpha-2 country code (e.g. US)",
  }),
).pipe(Schema.brand("CountryCode"));

export type Latitude = typeof Latitude.Type;
export const Latitude = Schema.Finite.check(
  Schema.isBetween({ minimum: -90, maximum: 90 }),
).pipe(Schema.brand("Latitude"));

export type Longitude = typeof Longitude.Type;
export const Longitude = Schema.Finite.check(
  Schema.isBetween({ minimum: -180, maximum: 180 }),
).pipe(Schema.brand("Longitude"));

const locationFields = {
  id: LocationId,
  title: LocationTitle,
  address: Schema.NullOr(LocationAddress),
  city: LocationCity,
  region: LocationRegion,
  zip: ZipCode,
  country: CountryCode,
  latitude: Latitude,
  longitude: Longitude,
  timezone: Schema.TimeZoneNamedFromString,
};

export type Location = typeof Location.Type;
export const Location = Schema.Struct({
  ...locationFields,
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

const LocationViewer = Schema.Struct({
  userId: UserId,
  saved: Schema.Boolean,
});

export type LocationWithViewer = typeof LocationWithViewer.Type;
export const LocationWithViewer = Schema.Struct({
  ...Location.fields,
  viewer: Schema.OptionFromNullOr(LocationViewer),
});

export type LocationInsert = typeof LocationInsert.Type;
export const LocationInsert = Schema.Struct(locationFields);
