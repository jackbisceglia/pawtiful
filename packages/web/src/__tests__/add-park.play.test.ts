import { Effect } from "effect";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { LocationsLayer } from "../lib/locations/layer.js";
import { Routes } from "../routes/index.js";
import { fakeAuth } from "./auth.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const run = (
  canCreateLocation: boolean,
  test: (
    page: Effect.Success<ReturnType<typeof mount>>,
  ) => Effect.Effect<void, unknown, Router.Router | TestHost.TestHost | TestHtmlHost.TestHtmlHost>,
) => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);

  return Effect.flatMap(mount(), test).pipe(
    Effect.scoped,
    Effect.provide([
      TestHost.layer(),
      TestHtmlHost.layer(),
      Router.memory({ routes: Routes, url: "/parks" }),
      fakeAuth(() => Effect.succeedSome({ email: "user@example.com", name: "Robin", canCreateLocation })),
      LocationsLayer,
    ]),
    Effect.runPromise,
  );
};
const mount = () => Play.make(App, { route: Routes.Locations() });
const link = Locator.attr("href", "/parks/add");
const form = Locator.tag("form");

it("hides the action and form when the session does not grant access", () => {
  vi.stubGlobal("fetch", () => Promise.resolve(Response.json([])));
  return run(
    false,
    Effect.fnUntraced(function* (page) {
      yield* page.expect(link).toHaveCount(0);
      const router = yield* Router.Router;
      yield* router.push(Routes.AddPark());
      yield* page.expect(form).toHaveCount(0);
      yield* page.expect(Locator.text("Page not found")).toExist();
    }),
  );
});

it("validates, posts with cookies and refreshes Parks after a successful save", () => {
  const requests: Request[] = [];
  const saved: unknown[] = [];
  vi.stubGlobal("fetch", async (url: URL, options: RequestInit) => {
    const request = new Request(url, options);
    if (request.method === "GET") return Response.json(saved);
    requests.push(request);
    if (requests.length === 1) return Response.json({ _tag: "Forbidden" }, { status: 403 });
    const data: unknown = await request.json();
    if (typeof data !== "object" || data === null) throw new Error("Invalid body");
    const park = {
      ...data,
      id: "test-park-01",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    };
    saved.push(park);
    return Response.json(park, { status: 201 });
  });

  return run(
    true,
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;
      yield* page.expect(link).toHaveText("Add park");
      yield* page.expect(Locator.text("There are no parks yet.")).toExist();
      yield* router.push(Routes.AddPark());
      const fill = (name: string, value: string) => page.fire(Locator.attr("name", name), "input", { value });
      yield* fill("title", "  Test Park ");
      yield* fill("zip", "02446");
      yield* fill("longitude", "-71.12");
      yield* fill("latitude", "91");
      yield* page.fire(form, "submit");
      yield* page.expect(Locator.text("Enter a number from −90 to 90.")).toExist();
      expect(requests).toHaveLength(0);
      yield* fill("latitude", "42.33");
      yield* page.fire(form, "submit");
      yield* page
        .expect(Locator.attr("role", "alert"))
        .toHaveText("You don’t have permission to add parks. Check your account.");
      expect(requests[0]?.url).toBe("https://api.example.com/api/locations");
      expect(requests[0]?.credentials).toBe("include");
      expect(yield* Effect.promise(() => requests[0]?.json() ?? Promise.resolve(null))).toEqual({
        title: "Test Park",
        address: null,
        city: "Brookline",
        region: "MA",
        zip: "02446",
        country: "US",
        latitude: 42.33,
        longitude: -71.12,
        timezone: "America/New_York",
      });
      yield* page.fire(form, "submit");
      yield* page.expect(Locator.text("Park added.")).toExist();
      yield* router.push(Routes.Locations());
      yield* page.expect(Locator.attr("href", "/parks/test-park-01")).toExist();
      yield* router.push(Routes.Location({ params: { id: "test-park-01" } }));
      yield* page.expect(Locator.tag("h1")).toHaveText("Test Park");
    }),
  );
});
