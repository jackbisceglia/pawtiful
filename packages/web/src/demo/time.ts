import { QUARTER_HOUR_MILLIS } from "@pawtiful/core/lib/schema";
import { DateTime } from "effect";

type Zone = DateTime.TimeZone.Named;

export const localDay = (instant: DateTime.Utc, zone: Zone) =>
  DateTime.formatIsoDate(DateTime.setZone(instant, zone));

export const shiftDay = (day: string, days: number) =>
  DateTime.formatIsoDateUtc(DateTime.add(DateTime.makeUnsafe(day), { days }));

export const dayRange = (day: string, timeZone: Zone) => {
  const midnight = DateTime.makeZonedUnsafe(day, {
    timeZone,
    adjustForTimeZone: true,
  });
  return {
    from: DateTime.toUtc(midnight),
    to: DateTime.toUtc(DateTime.add(midnight, { days: 1 })),
  };
};

export const slots = (day: string, zone: Zone) => {
  const { from, to } = dayRange(day, zone);
  const start = DateTime.toEpochMillis(from);
  const length = (DateTime.toEpochMillis(to) - start) / QUARTER_HOUR_MILLIS;
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: zone.id,
    hour: "numeric",
    minute: "2-digit",
    ...(length > 96 && { timeZoneName: "short" }),
  });
  return Array.from({ length }, (_, i) => {
    const millis = start + i * QUARTER_HOUR_MILLIS;
    return {
      startsAt: DateTime.makeUnsafe(millis),
      label: clock.format(millis),
    };
  });
};

export const dayLabel = (day: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(day));
