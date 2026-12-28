import { DateTime, Option, Schema } from "effect";
import { expect, it } from "vitest";

import { addDays, Day, dayLabel, dayOf, dayRange, isPast, minuteOfDay, slotsOf } from "../lib/visits/day.js";

const boston = DateTime.zoneMakeNamedUnsafe("America/New_York");
const utc = (iso: string) => DateTime.toUtc(DateTime.makeUnsafe(iso));
const day = (value: string) => Day.make(value);

it.each(["2026-02-30", "2026-13-01", "2026-1-1", "tomorrow", ""])("rejects %j as a day", (value) => {
  expect(Option.isNone(Schema.decodeUnknownOption(Day)(value))).toBe(true);
});

it("uses the park's date, not the visitor's or UTC's", () => {
  expect(dayOf(utc("2026-12-19T04:59:00Z"), boston)).toBe("2026-12-18");
  expect(dayOf(utc("2026-12-19T05:00:00Z"), boston)).toBe("2026-12-19");
  expect(addDays(day("2026-12-31"), 1)).toBe("2027-01-01");
});

it.each([
  { name: "an ordinary day", value: "2026-12-18", count: 48, first: "2026-12-18T05:00:00.000Z" },
  { name: "the day clocks go forward", value: "2026-03-08", count: 46, first: "2026-03-08T05:00:00.000Z" },
  { name: "the day clocks go back", value: "2026-11-01", count: 50, first: "2026-11-01T04:00:00.000Z" },
])("covers $name from midnight to midnight", ({ value, count, first }) => {
  const slots = slotsOf(day(value), boston);
  const { from, to } = dayRange(day(value), boston);

  expect(slots).toHaveLength(count);
  expect(DateTime.formatIso(from)).toBe(first);
  expect(slots.every((slot) => dayOf(slot, boston) === value)).toBe(true);
  expect(dayOf(to, boston)).toBe(addDays(day(value), 1));
});

it("skips the hour that doesn't exist and repeats the one that happens twice", () => {
  const hours = (value: string) => slotsOf(day(value), boston).map((slot) => minuteOfDay(slot, boston) / 60);

  expect(hours("2026-03-08")).not.toContain(2);
  expect(hours("2026-11-01").filter((hour) => hour === 1)).toHaveLength(2);
});

it("keeps the slot in progress open until it ends", () => {
  const startsAt = utc("2026-12-18T23:00:00Z");

  expect(isPast(startsAt, utc("2026-12-18T23:29:59Z"))).toBe(false);
  expect(isPast(startsAt, utc("2026-12-18T23:30:00Z"))).toBe(true);
});

it.each([
  ["2026-12-18", "Today", "Friday, December 18"],
  ["2026-12-19", "Tomorrow", "Saturday, December 19"],
  ["2026-12-17", "Yesterday", "Thursday, December 17"],
  ["2026-12-20", "Sunday", "December 20"],
])("labels %s as %s, %s", (value, label, date) => {
  expect(dayLabel(day(value), day("2026-12-18"))).toEqual({ label, date });
});
