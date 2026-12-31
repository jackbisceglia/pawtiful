import { SessionUserHeader } from "@pawtiful/core/modules/api/contract/middleware/session";
import { CreateGuestInput, type Guest } from "@pawtiful/core/modules/guests/contract/schema";
import { Array, Deferred, Effect, Layer, Option } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import type { User } from "../lib/auth/schema.js";
import { Routes } from "../routes/index.js";
import { guestNamed, robinId, samId } from "./api.js";
import { fakeAuth, fakeAuthChanges } from "./auth.js";
import { TestApiClientLayer } from "./config.js";
import { decodeBody, type Respond, stubFetch } from "./fetch.js";
import { stubImages } from "./photo.js";

const run = (
  respond: Respond,
  test: (page: Effect.Success<ReturnType<typeof mount>>) => Effect.Effect<void, unknown, TestHost.TestHost>,
) => {
  stubFetch(respond);

  return mount().pipe(
    Effect.flatMap(test),
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), TestApiClientLayer),
      Router.memory({ routes: Routes, history: Router.memoryHistory(Routes.Profile.href()) }),
      fakeAuth(() => Effect.succeedSome({ id: robinId, email: "robin@example.com", name: "robin" })),
    ]),
    Effect.runPromise,
  );
};

const mount = () => Play.make(App, Router.props(Routes));

const listing = (guests: readonly (typeof Guest.Encoded)[]) => () => Effect.sync(() => Response.json(guests));

afterEach(() => {
  vi.unstubAllGlobals();
});

const dogs = Locator.className("list");
const main = Locator.tag("main");
const addDog = Locator.attr("data-final-focus", "add-dog");
const sheet = Locator.className("sheet");
const addFirstDog = Locator.tag("button").pipe(Locator.inside(Locator.className("empty")));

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

it("shows the heading and a disabled button while the dogs load", () =>
  run(
    () => Effect.never,
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("role", "status")).toHaveText("Loading your dogs…");
      yield* page.expect(Locator.tag("h2")).toHaveText("My Dogs");
      yield* page.expect(addDog).toHaveAttribute("disabled", "");
    }),
  ));

it("keeps the name and says when the dogs can't load", () =>
  run(
    () => Effect.sync(() => new Response(null, { status: 503 })),
    Effect.fnUntraced(function* (page) {
      yield* page.expect(Locator.attr("role", "alert")).toHaveText(
        "We couldn’t load your dogs. Please refresh the page.",
      );
      yield* page.expect(Locator.tag("h1")).toHaveText("Robin");
    }),
  ));

/** Lists what it saves, once `saved` completes. */
const saving = (saved: Effect.Effect<void> = Effect.void) => {
  let guests: readonly (typeof Guest.Encoded)[] = [];

  return Effect.fnUntraced(function* (request: Request) {
    if (request.method === "GET") return Response.json(guests);

    const { name } = yield* decodeBody(CreateGuestInput, request);
    const guest = guestNamed(name);

    yield* saved;
    guests = Array.append(guests, guest);

    return Response.json(guest, { status: 201 });
  });
};

const submitDog = Effect.fnUntraced(function* (page: Effect.Success<ReturnType<typeof mount>>, name: string) {
  yield* page.fire(Locator.attr("name", "guest-name"), "input", { value: name });
  yield* page.fire(Locator.attr("name", "photo"), "change", { files: [new File(["photo"], "dog.jpg")] });
  yield* page.expect(Locator.text("Change photo")).toExist();
  yield* page.fire(Locator.className("guest-form"), "submit");
});

it("adds a first dog from the empty state, and another from the list, each in an empty form", () => {
  stubImages();

  return run(
    saving(),
    Effect.fnUntraced(function* (page) {
      yield* page.expect(main).toHaveText(/You haven’t added a dog yet\./);
      yield* page.expect(addDog).toExist();
      yield* page.click(addFirstDog);
      yield* page.expect(sheet).toHaveAttribute("role", "dialog");
      yield* submitDog(page, "Wren");
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(dogs).toHaveText("Wren");

      yield* page.click(addDog);
      yield* page.expect(Locator.text("Choose a photo")).toExist();
      yield* submitDog(page, "Otis");
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(dogs).toHaveText(/Wren.*Otis/);
    }),
  );
});

it("still lists a dog whose form was closed and reopened while it was saving", () => {
  stubImages();
  const saved = Deferred.makeUnsafe();

  return run(
    saving(Deferred.await(saved)),
    Effect.fnUntraced(function* (page) {
      yield* page.click(addDog);
      yield* submitDog(page, "Wren");
      yield* page.click(Locator.attr("aria-label", "Close"));
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.click(addDog);

      yield* Deferred.succeed(saved, undefined);
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(dogs).toHaveText("Wren");
    }),
  );
});

it("offers no more dogs at the limit", () =>
  run(
    listing(Array.makeBy(10, (i) => guestNamed(`Dog${i.toString()}`))),
    Effect.fnUntraced(function* (page) {
      yield* page.expect(dogs).toHaveText(/Dog9/);
      yield* page.expect(addDog).toHaveAttribute("disabled", "");
    }),
  ));

it("replaces active dogs on cross-tab switch and discards a pending dog creation from the previous User", () => {
  stubImages();
  const pendingCreate = Deferred.makeUnsafe<Response>();
  const changes = fakeAuthChanges();
  const robin: User = { id: robinId, email: "robin@example.com", name: "robin" };
  const sam: User = { id: samId, email: "sam@example.com", name: "sam" };
  let active: Option.Option<User> = Option.some(robin);

  stubFetch((request) => {
    const expected = request.headers.get(SessionUserHeader);
    if (request.method === "POST") {
      expect(expected).toBe(robinId);
      return Deferred.await(pendingCreate);
    }

    const list = expected === samId ? [{ ...guestNamed("Mochi"), userId: samId }] : [guestNamed("Wren")];
    return Effect.succeed(Response.json(list));
  });

  return mount().pipe(
    Effect.flatMap(
      Effect.fnUntraced(function* (page) {
        yield* page.expect(dogs).toHaveText("Wren");
        yield* page.click(addDog);
        yield* submitDog(page, "Otis");

        active = Option.some(sam);
        changes.notify();
        yield* page.expect(Locator.tag("h1")).toHaveText("Sam");
        yield* page.expect(dogs).toHaveText("Mochi");
        yield* page.expect(sheet).toHaveCount(0);

        yield* Deferred.succeed(pendingCreate, Response.json(guestNamed("Otis"), { status: 201 }));
        yield* TestHost.settle;
        yield* page.expect(dogs).toHaveText("Mochi");
      }),
    ),
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), TestApiClientLayer, changes.layer),
      Router.memory({ routes: Routes, history: Router.memoryHistory(Routes.Profile.href()) }),
      fakeAuth(() => Effect.sync(() => active)),
    ]),
    Effect.runPromise,
  );
});

it("rechecks the session on a 401 when adding a dog and leaves Profile when signed out", () => {
  stubImages();
  let signedOut = false;
  stubFetch((request) => {
    if (request.method === "GET") return Effect.succeed(Response.json([]));

    signedOut = true;
    return Effect.succeed(Response.json({ _tag: "Unauthorized" }, { status: 401 }));
  });

  return mount().pipe(
    Effect.flatMap(
      Effect.fnUntraced(function* (page) {
        yield* page.click(addFirstDog);
        yield* submitDog(page, "Wren");

        yield* page.expect(Locator.attr("href", "/auth/sign-in")).toExist();
        expect((yield* Router.Router).location().url).toBe("/");
      }),
    ),
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), TestApiClientLayer),
      Router.memory({ routes: Routes, history: Router.memoryHistory(Routes.Profile.href()) }),
      fakeAuth(() =>
        Effect.sync(() => (signedOut ? Option.none() : Option.some({ id: robinId, email: "robin@example.com", name: "robin" }))),
      ),
    ]),
    Effect.runPromise,
  );
});
