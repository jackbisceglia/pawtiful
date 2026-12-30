import type { Guest } from "@pawtiful/core/modules/guests/contract/schema";
import { Effect, Layer } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { ApiClientLayer } from "../lib/api/layer.js";
import { Routes } from "../routes/index.js";
import { guestNamed, robinId } from "./api.js";
import { fakeAuth } from "./auth.js";

const run = (
  respond: (request: Request) => Promise<Response>,
  test: (page: Effect.Success<ReturnType<typeof mount>>) => Effect.Effect<void, unknown, TestHost.TestHost>,
) => {
  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => respond(new Request(url, options)));

  return mount().pipe(
    Effect.flatMap(test),
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), ApiClientLayer),
      Router.memory({ routes: Routes, history: Router.memoryHistory(Routes.Profile.href()) }),
      fakeAuth(() => Effect.succeedSome({ id: robinId, email: "robin@example.com", name: "robin" })),
    ]),
    Effect.runPromise,
  );
};

const mount = () => Play.make(App, Router.props(Routes));

const listing = (guests: readonly (typeof Guest.Encoded)[]) => () => Promise.resolve(Response.json(guests));

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const dogs = Locator.className("list");
const main = Locator.tag("main");

it("shows the User's name, email and active dogs", () => {
  const wren = guestNamed("Wren");
  const respond = vi.fn(listing([wren, guestNamed("Otis")]));

  return run(
    respond,
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.tag("h1")).toHaveText("Robin");
      yield* page.expect(Locator.className("page__meta")).toHaveText("robin@example.com");
      yield* page.expect(dogs).toHaveText(/Wren.*Otis/);
      yield* page.expect(Locator.attr("alt", "Wren")).toHaveAttribute("src", wren.photo);

      expect(respond.mock.calls).toHaveLength(1);
      expect(respond).toHaveBeenCalledWith(
        expect.objectContaining({ url: "https://api.example.com/api/guests?status=active" }),
      );
    }),
  );
});

it("says so when there are no dogs", () =>
  run(
    listing([]),
    Effect.fnUntraced(function* (page) {
      yield* page.expect(main).toHaveText(/You haven’t added a dog yet\./);
      yield* page.expect(dogs).toHaveCount(0);
    }),
  ));

it("shows the heading while the dogs load", () =>
  run(
    () => new Promise(() => undefined),
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("role", "status")).toHaveText("Loading your dogs…");
      yield* page.expect(Locator.tag("h2")).toHaveText("My Dogs");
    }),
  ));

it("keeps the name and says when the dogs can't load", () =>
  run(
    () => Promise.resolve(new Response(null, { status: 503 })),
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("role", "alert")).toHaveText(
        "We couldn’t load your dogs. Please refresh the page.",
      );
      yield* page.expect(Locator.tag("h1")).toHaveText("Robin");
    }),
  ));
