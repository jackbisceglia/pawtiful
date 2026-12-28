import { floorToHalfHour, HALF_HOUR_MILLIS } from "@pawtiful/core/lib/schema";
import { Array, DateTime, Match, Schema, String as Str } from "effect";

const isCalendarDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

/** A calendar date at a Location, such as 2026-12-18. */
export type Day = typeof Day.Type;
export const Day = Schema.String.check(
  Schema.makeFilter((value) => isCalendarDate(value) || "Day must be a calendar date such as 2026-12-18"),
).pipe(Schema.brand("Day"));

export const dayOf = (instant: DateTime.DateTime, timeZone: DateTime.TimeZone): Day =>
  Day.make(DateTime.formatIsoDate(DateTime.setZone(instant, timeZone)));

export const addDays = (day: Day, days: number): Day =>
  Day.make(DateTime.formatIsoDateUtc(DateTime.add(DateTime.makeUnsafe(day), { days })));

/** Local midnight to the next. Daylight saving makes some days 23 or 25 hours long. */
export const dayRange = (day: Day, timeZone: DateTime.TimeZone) => {
  const midnight = (day: Day) => DateTime.toUtc(DateTime.makeZonedUnsafe(day, { timeZone, adjustForTimeZone: true }));

  return { from: midnight(day), to: midnight(addDays(day, 1)) };
};

/** Every half hour of a day at a Location. */
export const slotsOf = (day: Day, timeZone: DateTime.TimeZone): readonly DateTime.Utc[] => {
  const { from, to } = dayRange(day, timeZone);
  const count = Math.round((DateTime.toEpochMillis(to) - DateTime.toEpochMillis(from)) / HALF_HOUR_MILLIS);

  return Array.makeBy(count, (i) => DateTime.addDuration(from, i * HALF_HOUR_MILLIS));
};

/** Whether a slot is too late to join. The one in progress isn’t. */
export const isPast = (startsAt: DateTime.Utc, now: DateTime.Utc) =>
  DateTime.isLessThan(startsAt, floorToHalfHour(now));

export const minuteOfDay = (instant: DateTime.DateTime, timeZone: DateTime.TimeZone) => {
  const { hour, minute } = DateTime.toParts(DateTime.setZone(instant, timeZone));

  return hour * 60 + minute;
};

const format = (day: Day, options: Intl.DateTimeFormatOptions) =>
  DateTime.formatUtc(DateTime.makeUnsafe(day), { ...options, locale: "en-US" });

/** A day as its name and date: “Today” and “Friday, December 18”, or “Sunday” and “December 20”. */
export const dayLabel = (day: Day, today: Day) => {
  const near = (label: string) => ({ label, date: format(day, { weekday: "long", month: "long", day: "numeric" }) });

  return Match.value(day).pipe(
    Match.when(today, () => near("Today")),
    Match.when(addDays(today, 1), () => near("Tomorrow")),
    Match.when(addDays(today, -1), () => near("Yesterday")),
    Match.orElse(() => ({
      label: format(day, { weekday: "long" }),
      date: format(day, { month: "long", day: "numeric" }),
    })),
  );
};

/** A day as it reads in a sentence: “tomorrow” or “Sunday”. */
export const dayInSentence = (day: Day, today: Day) => {
  const { label } = dayLabel(day, today);
  const near = day >= addDays(today, -1) && day <= addDays(today, 1);

  return near ? Str.toLowerCase(label) : label;
};
