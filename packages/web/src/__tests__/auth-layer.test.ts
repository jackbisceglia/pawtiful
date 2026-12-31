import { Effect, Fiber, Layer, Option, Redacted, Stream } from "effect";
import { TestClock } from "effect/testing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { AuthLayer } from "../lib/auth/layer.js";
import { Auth, AuthChanges } from "../lib/auth/service.js";
import { TestConfigLayer } from "./config.js";

const user = { id: "00000000-0000-4000-8000-000000000001", name: "Robin", email: "robin@example.com" };
const credentials = { email: user.email, password: Redacted.make("test-password") };
const signedIn = () => Response.json({ user, session: {} });
const signedOut = () => Response.json(null);
const fetch = vi.fn<(url: string | URL | Request) => Promise<Response>>();

const respond = (answers: { readonly submit?: () => Response; readonly session?: () => Response; readonly signOut?: () => Response }) => {
  const { submit = signedIn, session = signedIn, signOut = signedOut } = answers;

  fetch.mockImplementation((url) => {
    const { pathname } = new URL(url instanceof Request ? url.url : url);
    if (pathname.endsWith("/get-session")) return Promise.resolve(session());
    if (pathname.endsWith("/sign-out")) return Promise.resolve(signOut());

    return Promise.resolve(submit());
  });
};

const signIn = Auth.use((auth) => auth.signIn(credentials));
const signUp = Auth.use((auth) => auth.signUp({ ...credentials, name: user.name }));
const signOut = Auth.use((auth) => auth.signOut());
const getSession = Auth.use((auth) => auth.getSession());

const HINT = "pawtiful.authenticated";
const stored = new Map<string, string>();

const run = <A, E>(effect: Effect.Effect<A, E, Auth>) =>
  effect.pipe(Effect.provide(Layer.provide(AuthLayer, TestConfigLayer)), Effect.runPromise);

beforeEach(() => {
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetch.mockReset();
  stored.clear();
});

it("requests the session from the configured API", async () => {
  respond({});

  await run(getSession);

  const input = fetch.mock.calls[0]?.[0];
  expect(input instanceof Request ? input.url : input?.toString()).toBe("https://api.example.com/api/auth/get-session");
});

it("reads the session back after signing in or up", async () => {
  respond({});

  expect(await run(signIn)).toEqual(user);
  expect(await run(signUp)).toEqual(user);
  expect(fetch).toHaveBeenCalledTimes(4);
});

it("explains a refused cookie", async () => {
  respond({ session: signedOut });

  expect((await run(Effect.flip(signIn)))._tag).toBe("CookiesBlocked");
  expect((await run(Effect.flip(signUp)))._tag).toBe("CookiesBlocked");
});

it.each([
  [401, { code: "INVALID_EMAIL_OR_PASSWORD" }, "InvalidCredentials"],
  [400, { code: "SOMETHING_ELSE" }, "AuthRejected"],
  [400, { code: null }, "AuthRejected"],
  [429, { message: "Too many requests" }, "TooManyAttempts"],
  [500, { code: "INTERNAL_SERVER_ERROR" }, "AuthUnavailable"],
])("explains a %i response", async (status, body, tag) => {
  respond({ submit: () => Response.json(body, { status }) });

  expect((await run(Effect.flip(signIn)))._tag).toBe(tag);
});

it.each(["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"])(
  "explains an email that is already taken (%s)",
  async (code) => {
    respond({ submit: () => Response.json({ code }, { status: 422 }) });

    expect((await run(Effect.flip(signUp)))._tag).toBe("EmailTaken");
  },
);

it("explains an unreachable API", async () => {
  fetch.mockRejectedValue(new TypeError("Failed to fetch"));

  expect((await run(Effect.flip(getSession)))._tag).toBe("AuthUnavailable");
});

it("gives up on an API that never answers", async () => {
  fetch.mockReturnValue(Effect.runPromise(Effect.never));

  const error = await Effect.gen(function* () {
    const check = yield* Effect.forkChild(Effect.flip(getSession));
    yield* TestClock.adjust("10 seconds");

    return yield* Fiber.join(check);
  }).pipe(Effect.provide(TestClock.layer()), run);

  expect(error._tag).toBe("AuthUnavailable");
});

it("explains a session it cannot read", async () => {
  respond({ session: () => Response.json({ user: { name: 1 } }) });

  expect((await run(Effect.flip(getSession)))._tag).toBe("AuthUnavailable");
});

it("remembers whether the User is signed in for the next page load", async () => {
  respond({ signOut: () => Response.json({ success: true }) });

  await run(signIn);
  expect(stored.get(HINT)).toBe("1");

  await run(signOut);
  expect(stored.has(HINT)).toBe(false);
});

it("keeps the hint when the server doesn’t confirm signing out", async () => {
  respond({ signOut: () => Response.json({ success: false }) });

  stored.set(HINT, "1");

  expect((await run(Effect.flip(signOut)))._tag).toBe("AuthUnavailable");
  expect(stored.get(HINT)).toBe("1");
});

it("forgets an expired session", async () => {
  respond({ session: signedOut });

  stored.set(HINT, "1");

  expect(await run(getSession)).toEqual(Option.none());
  expect(stored.has(HINT)).toBe(false);
});

it("still signs in when the browser blocks site data", async () => {
  respond({});
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get: () => {
      throw new DOMException("Access is denied", "SecurityError");
    },
  });

  expect(await run(signIn)).toEqual(user);
});

it("notifies other tabs on sign-in, sign-up and sign-out via BroadcastChannel", async () => {
  respond({ signOut: () => Response.json({ success: true }) });
  const received: unknown[] = [];

  await Effect.gen(function* () {
    const changes = yield* AuthChanges;
    const listener = yield* changes.pipe(
      Stream.runForEach(() => Effect.sync(() => received.push("changed"))),
      Effect.forkScoped,
    );

    yield* Effect.yieldNow;
    yield* signIn;
    yield* signUp;
    yield* signOut;
    yield* Effect.sleep("10 millis");
    yield* Fiber.interrupt(listener);
  }).pipe(Effect.scoped, Effect.provide(Layer.provide(AuthLayer, TestConfigLayer)), Effect.runPromise);

  expect(received).toHaveLength(3);
});

it("falls back to storage events when BroadcastChannel is unavailable", async () => {
  respond({ signOut: () => Response.json({ success: true }) });
  vi.stubGlobal("BroadcastChannel", undefined);

  const events = new EventTarget();
  vi.stubGlobal("addEventListener", events.addEventListener.bind(events));
  vi.stubGlobal("removeEventListener", events.removeEventListener.bind(events));
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => {
      stored.set(key, value);
      events.dispatchEvent(Object.assign(new Event("storage"), { key }));
    },
    removeItem: (key: string) => stored.delete(key),
  });

  const received: unknown[] = [];

  await Effect.gen(function* () {
    const changes = yield* AuthChanges;
    const listener = yield* changes.pipe(
      Stream.runForEach(() => Effect.sync(() => received.push("changed"))),
      Effect.forkScoped,
    );

    yield* Effect.yieldNow;
    yield* signIn;
    yield* signOut;
    yield* Effect.sleep("10 millis");
    yield* Fiber.interrupt(listener);
  }).pipe(Effect.scoped, Effect.provide(Layer.provide(AuthLayer, TestConfigLayer)), Effect.runPromise);

  expect(received).toHaveLength(2);
});
