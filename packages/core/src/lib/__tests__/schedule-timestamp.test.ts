import { expect, it } from "@effect/vitest";
import { Option, Schema } from "effect";

import { EventTimeRange } from "../../modules/events/contract/schema.js";
import { RescheduleVisitInput } from "../../modules/visits/contract/schema.js";
import { HalfHourUtcFromString } from "../schema.js";

it.each([
  "0",
  "2028-02-29",
  "2028-02-29T12:00:00",
  "2027-02-29T12:00:00Z",
  "2028-02-30T12:00:00-05:00",
  "2028-02-29T24:00:00Z",
  "2028-02-29T12:00:00.0001Z",
])("rejects invalid schedule timestamp %s", (startsAt) => {
  expect(
    Schema.decodeOption(RescheduleVisitInput)({
      locationId: "griggs-park1",
      startsAt,
    }),
  ).toSatisfy(Option.isNone);
});

it("rejects a rolled-over calendar date in a schedule query", () => {
  expect(
    Schema.decodeOption(EventTimeRange)({
      from: "2026-02-30T00:00:00Z",
      to: "2026-03-03T00:00:00Z",
    }),
  ).toSatisfy(Option.isNone);
});

it("applies offsets after checking the leap day and encodes in UTC", () => {
  const slot = Schema.decodeSync(HalfHourUtcFromString)(
    "2028-02-29T23:30:00-05:00",
  );
  expect(Schema.encodeSync(HalfHourUtcFromString)(slot)).toBe(
    "2028-03-01T04:30:00.000Z",
  );
});
