import { UpdateGuestRequest } from "@pawtiful/core/modules/api/contract/guests";
import type { Guest } from "@pawtiful/core/modules/guests/contract/schema";
import { Array, DateTime, Deferred, Effect, Layer, Option } from "effect";
import { TestClock } from "effect/testing";
import { Router } from "effect/ui";
import { HtmlPlay, TestHtmlHost } from "effect/ui/html/testing";
import { Locator, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { Routes } from "../routes/index.js";
import { eventAt, griggsPark, guestNamed, locationResponse, robinId } from "./api.js";
import { fakeAuth } from "./auth.js";
import { TestApiClientLayer } from "./config.js";
import { decodeBody, stubFetch } from "./fetch.js";
import { stubImages } from "./photo.js";

const now = "2026-12-18T18:14:00-05:00";
const sevenPm = "2026-12-19T00:00:00.000Z";
const newPhoto = `data:image/jpeg;base64,${btoa("small")}`;

const wren = guestNamed("Wren");
const otis = guestNamed("Otis");

type Refusal = { readonly status: number; readonly body?: object };

/** Keeps Wren and Otis, and shows them both on a Visit at 7:00 pm. */
const guestsApi = () => {
  const api = {
    guests: [wren, otis] as readonly (typeof Guest.Encoded)[],
    saves: Array.empty<{ readonly id: string | undefined; readonly changes: object }>(),
    refusal: Option.none<Refusal>(),
    saved: Effect.void,
    archives: Array.empty<string | undefined>(),
  };

  const save = Effect.fnUntraced(function* (request: Request, id: string | undefined) {
    const { saved, refusal } = api;
    const changes = yield* decodeBody(UpdateGuestRequest, request);
    api.saves.push({ id, changes });
    yield* saved;

    if (Option.isSome(refusal)) return Response.json(refusal.value.body ?? {}, { status: refusal.value.status });

    api.guests = Array.map(api.guests, (guest) =>
      guest.id === id ? { ...guest, name: changes.name ?? guest.name, photo: changes.photo ?? guest.photo } : guest,
    );

    return Response.json(Option.getOrThrow(Array.findFirst(api.guests, (guest) => guest.id === id)));
  });

  const archive = Effect.fnUntraced(function* (id: string | undefined) {
    const { saved, refusal } = api;
    api.archives.push(id);
    yield* saved;

    if (Option.isSome(refusal)) return Response.json(refusal.value.body ?? {}, { status: refusal.value.status });

    const removed = Option.getOrThrow(Array.findFirst(api.guests, (guest) => guest.id === id));
    api.guests = Array.filter(api.guests, (guest) => guest !== removed);

    return Response.json({ ...removed, archivedAt: sevenPm });
  });

  stubFetch((request) => {
    const { pathname } = new URL(request.url);
    if (request.method === "PATCH") return save(request, pathname.split("/").at(-1));
    if (request.method === "DELETE") return archive(pathname.split("/").at(-1));

    return Effect.sync(() => {
      const event = eventAt(sevenPm, [
        { user: { id: robinId, displayName: "Robin", photo: null }, guests: api.guests },
      ]);

      if (pathname === "/api/guests") return Response.json(api.guests);
      if (pathname.endsWith("/events")) return Response.json([event]);
      if (pathname === "/api/visits") {
        const guestIds = Array.map(api.guests, ({ id }) => id);
        const { id: eventId, createdAt, updatedAt } = event;
        return Response.json([
          { id: crypto.randomUUID(), userId: robinId, eventId, guestIds, createdAt, updatedAt, event: { ...event, location: griggsPark } },
        ]);
      }
      return locationResponse(request.url, [griggsPark], []);
    });
  });

  return api;
};

const mount = () => HtmlPlay.make(App, Router.props(Routes));

const run = (
  test: (
    page: Effect.Success<ReturnType<typeof mount>>,
  ) => Effect.Effect<void, unknown, Router.Router | TestHost.TestHost | TestHtmlHost.TestHtmlHost>,
) =>
  TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe(now))).pipe(
    Effect.andThen(mount()),
    Effect.flatMap(test),
    Effect.scoped,
    Effect.provide([
      Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), TestClock.layer(), TestApiClientLayer),
      Router.memory({ routes: Routes, history: Router.memoryHistory(Routes.Profile.href()) }),
      fakeAuth(() => Effect.succeedSome({ id: robinId, email: "robin@example.com", name: "robin" })),
    ]),
    Effect.runPromise,
  );

beforeEach(() => {
  stubImages();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const editing = (name: string) => Locator.attr("aria-label", `Edit ${name}`);
const returnTarget = Locator.attr("data-final-focus", "edit-dog");
const sheet = Locator.className("sheet");
const nameInput = Locator.attr("name", "guest-name");
const photoInput = Locator.attr("name", "photo");
const photo = Locator.tag("img").pipe(Locator.inside(sheet));
const save = Locator.attr("type", "submit");
const close = Locator.attr("aria-label", "Close");
const alert = Locator.attr("role", "alert");
const more = Locator.attr("aria-label", "More");
const archiveDog = Locator.attr("role", "menuitem").pipe(Locator.and(Locator.text("Archive dog")));
const confirm = Locator.attr("role", "alertdialog");
const confirmArchive = Locator.className("btn--danger");
const file = new File(["photo"], "dog.jpg", { type: "image/jpeg" });

it("renames a dog without sending its photo, and returns to its card", () => {
  const api = guestsApi();

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Otis"));
      yield* page.expect(sheet).toHaveText(/Edit dog/);
      yield* page.expect(nameInput).toHaveValue("Otis");
      yield* page.expect(photo).toHaveAttribute("src", otis.photo);
      yield* page.expect(Locator.text("Change photo")).toExist();

      yield* page.type(nameInput, " Otto ");
      yield* page.click(save);
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(returnTarget).toHaveAttribute("aria-label", "Edit Otto");
      yield* page.expect(editing("Wren")).toExist();
      expect(api.saves).toEqual([{ id: otis.id, changes: { name: "Otto" } }]);
    }),
  );
});

it("sends only the photo when the name stays", () => {
  const api = guestsApi();

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.change(photoInput, { files: [file] });
      yield* page.expect(photo).toHaveAttribute("src", newPhoto);

      yield* page.click(save);
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(Locator.attr("alt", "Wren")).toHaveAttribute("src", newPhoto);
      expect(api.saves).toEqual([{ id: wren.id, changes: { photo: newPhoto } }]);
    }),
  );
});

it("offers to save only a valid change", () => {
  guestsApi();

  return run(
    Effect.fnUntraced(function* (page) {
      const disabled = save.pipe(Locator.and(Locator.attr("disabled", "")));

      yield* page.click(editing("Wren"));
      yield* page.expect(disabled).toExist();
      yield* page.type(nameInput, "Wrenna");
      yield* page.expect(disabled).toHaveCount(0);
      yield* page.type(nameInput, "Wren ");
      yield* page.expect(disabled).toExist();
      yield* page.type(nameInput, " ");
      yield* page.expect(alert).toHaveText("Enter your dog’s name.");
      yield* page.expect(disabled).toExist();
      yield* page.type(nameInput, "a".repeat(81));
      yield* page.expect(alert).toHaveText("Use 80 characters or fewer.");
      yield* page.expect(disabled).toExist();
    }),
  );
});

it("keeps the current photo when the browser can't open another", () => {
  const api = guestsApi();
  vi.stubGlobal("createImageBitmap", () => Promise.reject(new Error("unsupported")));

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.change(photoInput, { files: [file] });
      yield* page.expect(alert).toHaveText("We couldn’t open that photo. Try a JPEG or PNG.");
      yield* page.expect(photo).toHaveAttribute("src", wren.photo);

      yield* page.type(nameInput, "Wrenna");
      yield* page.click(save);
      yield* page.expect(sheet).toHaveCount(0);
      expect(api.saves).toEqual([{ id: wren.id, changes: { name: "Wrenna" } }]);
    }),
  );
});

it("discards a closed draft and starts each dog from its own details", () => {
  const api = guestsApi();

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.type(nameInput, "Wrenna");
      yield* page.change(photoInput, { files: [file] });
      yield* page.expect(photo).toHaveAttribute("src", newPhoto);
      yield* page.click(close);
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(returnTarget).toHaveAttribute("aria-label", "Edit Wren");

      yield* page.click(editing("Otis"));
      yield* page.expect(nameInput).toHaveValue("Otis");
      yield* page.expect(photo).toHaveAttribute("src", otis.photo);
      yield* page.click(close);
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(returnTarget).toHaveAttribute("aria-label", "Edit Otis");

      yield* page.click(editing("Wren"));
      yield* page.expect(nameInput).toHaveValue("Wren");
      yield* page.expect(photo).toHaveAttribute("src", wren.photo);
      expect(api.saves).toEqual([]);
    }),
  );
});

it("ignores a photo that finishes loading after another dog is opened", () => {
  guestsApi();
  const opened = Deferred.makeUnsafe<{ width: number; height: number; close: () => void }>();
  vi.stubGlobal("createImageBitmap", () => Effect.runPromise(Deferred.await(opened)));

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.type(nameInput, "Wrenna");
      yield* page.change(photoInput, { files: [file] });
      yield* page.expect(save).toHaveAttribute("disabled", "");
      yield* page.click(close);
      yield* page.expect(sheet).toHaveCount(0);

      yield* page.click(editing("Otis"));
      yield* Deferred.succeed(opened, { width: 400, height: 300, close: () => undefined });
      yield* page.type(nameInput, "Otto");
      yield* page.expect(photo).toHaveAttribute("src", otis.photo);
      yield* page.expect(save.pipe(Locator.and(Locator.attr("disabled", "")))).toHaveCount(0);
    }),
  );
});

it.each<[string, Option.Option<Refusal>, RegExp]>([
  ["success", Option.none(), /Wrenna.*Otis/],
  ["failure", Option.some({ status: 503 }), /Wren.*Otis/],
])("leaves another dog's sheet alone when an earlier save ends in %s", (_, refusal, listed) => {
  const api = guestsApi();
  const saved = Deferred.makeUnsafe();
  api.saved = Deferred.await(saved);
  api.refusal = refusal;

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.type(nameInput, "Wrenna");
      yield* page.click(save);
      yield* page.click(close);
      yield* page.expect(sheet).toHaveCount(0);

      yield* page.click(editing("Otis"));
      yield* page.type(nameInput, "Otto");
      yield* Deferred.succeed(saved, undefined);

      yield* page.expect(Locator.className("guest-list")).toHaveText(listed);
      yield* page.expect(nameInput).toHaveValue("Otto");
      yield* page.expect(alert).toHaveCount(0);

      api.saved = Effect.void;
      api.refusal = Option.none();
      yield* page.click(save);
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(returnTarget).toHaveAttribute("aria-label", "Edit Otto");
      expect(api.saves).toEqual([
        { id: wren.id, changes: { name: "Wrenna" } },
        { id: otis.id, changes: { name: "Otto" } },
      ]);
    }),
  );
});

it("shows the draft of a dog that is reopened while it saves, and its failure", () => {
  const api = guestsApi();
  const saved = Deferred.makeUnsafe();
  api.saved = Deferred.await(saved);
  api.refusal = Option.some({ status: 503 });

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.type(nameInput, "Wrenna");
      yield* page.click(save);
      yield* page.click(close);
      yield* page.expect(sheet).toHaveCount(0);

      yield* page.click(editing("Wren"));
      yield* page.expect(nameInput).toHaveValue("Wrenna");
      yield* page.expect(save).toHaveAttribute("aria-busy", "true");

      yield* Deferred.succeed(saved, undefined);
      yield* page.expect(alert).toHaveText("We couldn’t save your changes. Please try again.");
      yield* page.expect(nameInput).toHaveValue("Wrenna");
    }),
  );
});

it("starts fresh when a dog is reopened after its save", () => {
  guestsApi();

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.type(nameInput, "Wrenna");
      yield* page.click(save);
      yield* page.expect(sheet).toHaveCount(0);

      yield* page.click(editing("Wrenna"));
      yield* page.expect(nameInput).toHaveValue("Wrenna");
      yield* page.expect(save).toHaveAttribute("disabled", "");
      yield* page.expect(save.pipe(Locator.and(Locator.attr("aria-busy", "true")))).toHaveCount(0);
    }),
  );
});

it.each<[Refusal, string]>([
  [{ status: 503 }, "We couldn’t save your changes. Please try again."],
  [{ status: 401, body: { _tag: "Unauthorized" } }, "Sign in again to save your changes."],
  [
    { status: 404, body: { _tag: "GuestNotFound", guestId: wren.id } },
    "This dog was removed. Please refresh the page.",
  ],
  [
    { status: 409, body: { _tag: "GuestArchived", guestId: wren.id } },
    "This dog was removed. Please refresh the page.",
  ],
])("keeps the draft and explains a refused save", (refusal, message) => {
  const api = guestsApi();
  api.refusal = Option.some(refusal);

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.type(nameInput, "Wrenna");
      yield* page.change(photoInput, { files: [file] });
      yield* page.expect(photo).toHaveAttribute("src", newPhoto);
      yield* page.click(save);

      yield* page.expect(alert).toHaveText(message);
      yield* page.expect(nameInput).toHaveValue("Wrenna");
      yield* page.expect(photo).toHaveAttribute("src", newPhoto);

      api.refusal = Option.none();
      yield* page.click(save);
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(editing("Wrenna")).toExist();
      expect(api.saves[1]).toEqual({ id: wren.id, changes: { name: "Wrenna", photo: newPhoto } });
    }),
  );
});

it("shows a saved change on Upcoming and on a schedule it already loaded", () => {
  guestsApi();
  const park = Routes.Location({ params: { id: griggsPark.id } });
  const who = Locator.attr("aria-label", "See who is going at 7:00 pm");
  const goers = Locator.className("who-list");

  return run(
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;

      yield* router.push(Routes.Dashboard());
      yield* page.expect(Locator.text("Wren and Otis are going")).toExist();
      yield* router.push(park);
      yield* page.click(who);
      yield* page.expect(goers).toHaveText(/Wren.*Otis/);

      yield* router.push(Routes.Profile());
      yield* page.click(editing("Wren"));
      yield* page.type(nameInput, "Birdie");
      yield* page.change(photoInput, { files: [file] });
      yield* page.expect(photo).toHaveAttribute("src", newPhoto);
      yield* page.click(save);
      yield* page.expect(editing("Birdie")).toExist();

      yield* router.push(Routes.Dashboard());
      yield* page.expect(Locator.text("Birdie and Otis are going")).toExist();
      yield* page.expect(Locator.attr("alt", "Birdie")).toHaveAttribute("src", newPhoto);

      yield* router.push(park);
      yield* page.click(who);
      yield* page.expect(goers).toHaveText(/Birdie.*Otis/);
    }),
  );
});

it("asks before archiving a dog, and keeps the draft when the answer is no", () => {
  const api = guestsApi();

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.type(nameInput, "Wrenna");
      yield* page.click(more);
      yield* page.click(archiveDog);
      yield* page.expect(confirm).toHaveText(/Archive Wren\?/);

      yield* page.click(Locator.text("Cancel"));
      yield* page.expect(confirm).toHaveCount(0);
      yield* page.expect(nameInput).toHaveValue("Wrenna");
      expect(api.archives).toEqual([]);
    }),
  );
});

it("archives a dog, and returns to the heading because its card is gone", () => {
  const api = guestsApi();

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.click(more);
      yield* page.click(archiveDog);
      yield* page.click(confirmArchive);

      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(editing("Wren")).toHaveCount(0);
      yield* page.expect(editing("Otis")).toExist();
      yield* page.expect(returnTarget).toHaveText("My Dogs");
      expect(api.archives).toEqual([wren.id]);
      expect(api.saves).toEqual([]);
    }),
  );
});

it.each<[Refusal, string]>([
  [{ status: 503 }, "We couldn’t archive your dog. Please try again."],
  [{ status: 401, body: { _tag: "Unauthorized" } }, "Sign in again to archive your dog."],
  [
    { status: 404, body: { _tag: "GuestNotFound", guestId: wren.id } },
    "This dog was removed. Please refresh the page.",
  ],
])("explains a refused archive, and lets the User try again", (refusal, message) => {
  const api = guestsApi();
  api.refusal = Option.some(refusal);

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.click(more);
      yield* page.click(archiveDog);
      yield* page.click(confirmArchive);
      yield* page.expect(alert).toHaveText(message);
      yield* page.expect(editing("Wren")).toExist();

      api.refusal = Option.none();
      yield* page.click(confirmArchive);
      yield* page.expect(sheet).toHaveCount(0);
      yield* page.expect(editing("Wren")).toHaveCount(0);
    }),
  );
});

it.each<[string, Option.Option<Refusal>, number]>([
  ["success", Option.none(), 0],
  ["failure", Option.some({ status: 503 }), 1],
])("leaves another dog's sheet alone when an earlier archive ends in %s", (_, refusal, cards) => {
  const api = guestsApi();
  const archived = Deferred.makeUnsafe();
  api.saved = Deferred.await(archived);
  api.refusal = refusal;

  return run(
    Effect.fnUntraced(function* (page) {
      yield* page.click(editing("Wren"));
      yield* page.click(more);
      yield* page.click(archiveDog);
      yield* page.click(confirmArchive);
      yield* page.click(close);
      yield* page.expect(sheet).toHaveCount(0);

      yield* page.click(editing("Otis"));
      yield* page.type(nameInput, "Otto");
      yield* page.click(more);
      yield* page.click(archiveDog);
      yield* Deferred.succeed(archived, undefined);

      yield* page.expect(editing("Wren")).toHaveCount(cards);
      yield* page.expect(confirm).toHaveText(/Archive Otis\?/);
      yield* page.expect(alert).toHaveCount(0);
      yield* page.expect(nameInput).toHaveValue("Otto");
    }),
  );
});

it("takes an archived dog off Upcoming and a schedule it already loaded", () => {
  guestsApi();
  const park = Routes.Location({ params: { id: griggsPark.id } });
  const who = Locator.attr("aria-label", "See who is going at 7:00 pm");
  const goers = Locator.className("who-list");

  return run(
    Effect.fnUntraced(function* (page) {
      const router = yield* Router.Router;

      yield* router.push(Routes.Dashboard());
      yield* page.expect(Locator.text("Wren and Otis are going")).toExist();
      yield* router.push(park);
      yield* page.click(who);
      yield* page.expect(goers).toHaveText(/Wren.*Otis/);

      yield* router.push(Routes.Profile());
      yield* page.click(editing("Wren"));
      yield* page.click(more);
      yield* page.click(archiveDog);
      yield* page.click(confirmArchive);
      yield* page.expect(editing("Wren")).toHaveCount(0);

      yield* router.push(Routes.Dashboard());
      yield* page.expect(Locator.text("Otis is going")).toExist();

      yield* router.push(park);
      yield* page.click(who);
      yield* page.expect(goers).toHaveText(/^(?!.*Wren).*Otis/);
    }),
  );
});
