import { Deferred, Effect, Layer, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { TestHtmlHost } from "effect/ui/html/testing";
import { Locator, Play, TestHost } from "effect/ui/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GuestForm } from "../features/guests/form.component.js";
import { ApiClientLayer } from "../lib/api/layer.js";

const Message = UiSchema.TaggedEnum({ GuestAdded: { name: Schema.String } });

const Example = Html.component({
  name: "Example",
  model: Schema.Struct({ added: Schema.String }),
  message: Message,
}).make({
  init: () => ({ added: "" }),
  update: { GuestAdded: (_, { name }) => ({ added: name }) },
  view: (h, { added }) =>
    h.div.children(
      GuestForm(h, { onEmit: { GuestAdded: ({ guest }) => Message.GuestAdded({ name: guest.name }) } }),
      h.output.children(added),
    ),
});

const nameInput = Locator.attr("name", "guest-name");
const photoInput = Locator.attr("name", "photo");
const added = Locator.tag("output");
const file = new File(["photo"], "biscuit.jpg", { type: "image/jpeg" });

const drawImage = vi.fn();

const run = (
  respond: (request: Request) => Promise<Response>,
  test: (page: Effect.Success<ReturnType<typeof mount>>) => Effect.Effect<void, unknown, TestHost.TestHost>,
) => {
  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => respond(new Request(url, options)));

  return mount().pipe(
    Effect.flatMap(test),
    Effect.scoped,
    Effect.provide(Layer.mergeAll(TestHost.layer(), TestHtmlHost.layer(), ApiClientLayer)),
    Effect.runPromise,
  );
};

const mount = () => Play.make(Example, {});

const created = async (request: Request) => {
  const at = "2026-12-18T23:14:00.000Z";
  const { name, photo } = (await request.json()) as { readonly name: string; readonly photo: string };

  return Response.json(
    { id: crypto.randomUUID(), userId: crypto.randomUUID(), name, photo, archivedAt: null, createdAt: at, updatedAt: at },
    { status: 201 },
  );
};

const failure = (status: number, body: object = {}) => () => Promise.resolve(Response.json(body, { status }));

const fill = Effect.fnUntraced(function* (page: Effect.Success<ReturnType<typeof mount>>) {
  yield* page.fire(nameInput, "input", { value: "  Biscuit " });
  yield* page.fire(photoInput, "change", { files: [file] });
  yield* page.expect(Locator.text("Change photo")).toExist();
});

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);
  drawImage.mockClear();

  vi.stubGlobal("createImageBitmap", () => Promise.resolve({ width: 400, height: 300, close: () => undefined }));
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => ({ fillRect: () => undefined, drawImage });
      convertToBlob = ({ type }: { readonly type: string }) => Promise.resolve(new Blob(["small"], { type }));
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("adds a dog with a small square photo from the middle of the one chosen", () => {
  const request = Deferred.makeUnsafe<Request>();

  return run(
    (sent) => {
      Effect.runSync(Deferred.succeed(request, sent.clone()));
      return created(sent);
    },
    Effect.fnUntraced(function* (page) {
      yield* fill(page);
      expect(drawImage.mock.calls[0]?.slice(1)).toEqual([50, 0, 300, 300, 0, 0, 216, 216]);

      yield* page.fire(Locator.tag("form"), "submit");
      yield* page.expect(added).toHaveText("Biscuit");

      const sent = yield* Deferred.await(request);
      expect(new URL(sent.url).pathname).toBe("/api/guests");
      expect(yield* Effect.promise(() => sent.json())).toEqual({
        name: "Biscuit",
        photo: `data:image/jpeg;base64,${btoa("small")}`,
      });
    }),
  );
});

it("asks for a name and a photo before sending anything", () => {
  const respond = vi.fn(created);

  return run(
    respond,
    Effect.fnUntraced(function* (page) {
      yield* page.fire(nameInput, "input", { value: "   " });
      yield* page.fire(Locator.tag("form"), "submit");

      yield* page.expect(Locator.text("Enter your dog’s name.")).toExist();
      yield* page.expect(Locator.text("Choose a photo of your dog.")).toExist();
      expect(respond).not.toHaveBeenCalled();
    }),
  );
});

it("asks for another photo when the browser can't open one", () =>
  run(
    created,
    Effect.fnUntraced(function* (page) {
      yield* fill(page);
      vi.stubGlobal("createImageBitmap", () => Promise.reject(new Error("unsupported")));
      yield* page.fire(photoInput, "change", { files: [file] });

      yield* page.expect(Locator.text("We couldn’t open that photo. Try a JPEG or PNG.")).toExist();
      yield* page.expect(Locator.text("Choose a photo")).toExist();
    }),
  ));

it.each([
  [failure(401, { _tag: "Unauthorized" }), "Sign in again to add your dog."],
  [failure(409, { _tag: "GuestLimitReached", limit: 10 }), "You already have 10 dogs, which is the limit."],
  [failure(503), "We couldn’t add your dog. Please try again."],
])("keeps the form and explains a failure", (respond, message) =>
  run(
    respond,
    Effect.fnUntraced(function* (page) {
      yield* fill(page);
      yield* page.fire(Locator.tag("form"), "submit");

      yield* page.expect(Locator.attr("role", "alert")).toHaveText(message);
      yield* page.expect(Locator.text("Change photo")).toExist();
      yield* page.expect(added).toHaveText("");
    }),
  ));
