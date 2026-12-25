import { Effect, Layer, Option, Redacted } from "effect";
import { KeyValueStore } from "effect/persistence";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { AuthLive } from "../lib/auth/layer.js";
import { Auth } from "../lib/auth/service.js";

const user = { name: "Robin", email: "robin@example.com" };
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
const hint = KeyValueStore.KeyValueStore.use((store) => store.get(HINT));
const setHint = KeyValueStore.KeyValueStore.use((store) => store.set(HINT, "1"));

const run = <A, E>(effect: Effect.Effect<A, E, Auth | KeyValueStore.KeyValueStore>) =>
  effect.pipe(
    Effect.provide(AuthLive.pipe(Layer.provideMerge(KeyValueStore.layerMemory))),
    Effect.runPromise,
  );

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", "https://api.example.com");
  vi.stubEnv("VITE_API_URL_PORT", undefined);
  vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetch.mockReset();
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

it("explains a session it cannot read", async () => {
  respond({ session: () => Response.json({ user: { name: 1 } }) });

  expect((await run(Effect.flip(getSession)))._tag).toBe("AuthUnavailable");
});

it("remembers whether the User is signed in for the next page load", async () => {
  respond({ signOut: () => Response.json({ success: true }) });

  const hints = await run(
    Effect.gen(function* () {
      yield* signIn;
      const afterSignIn = yield* hint;

      yield* signOut;

      return [afterSignIn, yield* hint];
    }),
  );

  expect(hints).toEqual(["1", undefined]);
});

it("keeps the hint when the server doesn’t confirm signing out", async () => {
  respond({ signOut: () => Response.json({ success: false }) });

  const [error, stored] = await run(
    Effect.gen(function* () {
      yield* setHint;

      return [yield* Effect.flip(signOut), yield* hint] as const;
    }),
  );

  expect(error._tag).toBe("AuthUnavailable");
  expect(stored).toBe("1");
});

it("forgets an expired session", async () => {
  respond({ session: signedOut });

  const [session, stored] = await run(
    Effect.gen(function* () {
      yield* setHint;

      return [yield* getSession, yield* hint] as const;
    }),
  );

  expect(session).toEqual(Option.none());
  expect(stored).toBeUndefined();
});
