import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { DateTime, Option } from "effect";
import { describe, expect, it } from "vitest";

import { AppRoute } from "./routes.js";

const parse = (href: string) => Option.getOrThrow(AppRoute.parse(href));

describe("demo navigation", () => {
  it("keeps the three tabs separate from the park schedule", () => {
    expect(parse("/")._tag).toBe("Home");
    expect(parse("/parks")._tag).toBe("Parks");
    expect(parse("/profile")._tag).toBe("Profile");
    expect(parse("/locations/griggs-park1")._tag).toBe("Location");
  });

  it("preserves a Visit's time across a direct link and ignores off-slot times", () => {
    const params = { id: LocationId.make("griggs-park1") };
    const at = DateTime.makeUnsafe("2026-12-19T16:15:00Z");
    const href = AppRoute.Location.href({ params, search: { at } });
    const route = parse(href);
    expect(route).toEqual(AppRoute.Location({ params, search: { at } }));
    expect(AppRoute.printPath(route)).toBe("/locations/griggs-park1");
    expect(parse("/locations/griggs-park1?at=2026-12-19T16:17:00Z")).toEqual(
      AppRoute.Location({ params }),
    );
  });
});
