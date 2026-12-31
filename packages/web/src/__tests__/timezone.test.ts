import { DateTime } from "effect";
import { expect, it } from "vitest";

import { timezoneAbbreviation } from "../lib/locations/timezone.js";

it("follows daylight saving", () => {
  const boston = DateTime.zoneMakeNamedUnsafe("America/New_York");

  expect(timezoneAbbreviation(boston, DateTime.makeUnsafe("2026-01-15T12:00:00Z"))).toBe("EST");
  expect(timezoneAbbreviation(boston, DateTime.makeUnsafe("2026-07-15T12:00:00Z"))).toBe("EDT");
});
