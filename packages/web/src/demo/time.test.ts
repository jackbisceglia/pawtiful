import { DateTime } from "effect";
import { describe, expect, it } from "vitest";

import { dayRange, localDay, shiftDay, slots } from "./time.js";

const zone = DateTime.zoneMakeNamedUnsafe("America/New_York");

describe("Location time", () => {
  it("queries one local day and renders every quarter hour", () => {
    const day = localDay(DateTime.makeUnsafe("2026-12-06T03:30:00Z"), zone);
    expect(day).toBe("2026-12-05");
    const range = dayRange(day, zone);
    expect(DateTime.formatIso(range.from)).toBe("2026-12-05T05:00:00.000Z");
    expect(DateTime.formatIso(range.to)).toBe("2026-12-06T05:00:00.000Z");
    const times = slots(day, zone);
    expect(times).toHaveLength(96);
    expect(times.at(-1)?.label).toBe("11:45 PM");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("skips missing times and distinguishes repeated times", () => {
    const spring = slots("2026-03-08", zone);
    expect(spring).toHaveLength(92);
    expect(spring[8]?.label).toBe("3:00 AM");
    const fall = slots("2026-11-01", zone);
    expect(fall).toHaveLength(100);
    expect(fall[4]?.label).not.toBe(fall[8]?.label);
  });
});
