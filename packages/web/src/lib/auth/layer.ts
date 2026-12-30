import { ApiUrl } from "@pawtiful/core/lib/config/api";
import { createAuthClient } from "better-auth/client";
import { Effect, Layer, Match, Option, Predicate, Redacted, Schema } from "effect";
import { KeyValueStore } from "effect/persistence";

import { ViteConfigProviderLayer } from "../config/ViteProvider.js";
import {
  AuthRejected,
  AuthUnavailable,
  CookiesBlocked,
  EmailTaken,
  InvalidCredentials,
  type RequestError,
  TooManyAttempts,
} from "./errors.js";
import { type SignInCredentials, type SignUpCredentials, User } from "./schema.js";
import { Auth } from "./service.js";
import { sessionChangeKey } from "./session.query.js";

// index.html reads this key before the app loads.
const SIGNED_IN_KEY = "pawtiful.authenticated";

const makeClient = (baseURL: string) =>
  createAuthClient({
    baseURL,
    fetchOptions: { credentials: "include", cache: "no-store" },
  });

type Client = ReturnType<typeof makeClient>;

type Rejection = { readonly status: number; readonly code?: unknown };

type Response =
  | { readonly data: unknown; readonly error: null }
  | { readonly data: null; readonly error: Rejection };

const SignedOutResponse = Schema.Struct({ success: Schema.Literal(true) });

const SessionResponse = Schema.OptionFromNullOr(Schema.Struct({ user: User }));

const decodeResponse = <A, I>(schema: Schema.Codec<A, I>, response: unknown) =>
  Schema.decodeUnknownEffect(schema)(response).pipe(
    Effect.mapError((cause) => new AuthUnavailable({ cause })),
  );

const toRequestError = (rejection: Rejection): RequestError =>
  Match.value(rejection).pipe(
    Match.when({ status: 429 }, () => new TooManyAttempts()),
    Match.when({ status: (status) => status >= 500 }, (cause) => new AuthUnavailable({ cause })),
    Match.orElse(
      (cause) => new AuthRejected({ code: Predicate.isString(cause.code) ? cause.code : undefined, cause }),
    ),
  );

// Reading `localStorage` throws when the browser blocks site data.
const BrowserStorageLayer = KeyValueStore.layerStorage(() => localStorage).pipe(
  Layer.catchCause(() => KeyValueStore.layerMemory),
);

export const AuthLayer = Layer.effect(
  Auth,
  Effect.gen(function* () {
    const store = yield* KeyValueStore.KeyValueStore;

    const url = yield* ApiUrl;
    const client = makeClient(url);

    const request = Effect.fnUntraced(function* (
      call: (client: Client, options: { readonly signal: AbortSignal }) => Promise<Response>,
    ) {
      const response = yield* Effect.tryPromise({
        try: (signal) => call(client, { signal }),
        catch: (cause) => new AuthUnavailable({ cause }),
      }).pipe(
        Effect.timeout("10 seconds"),
        Effect.catchTag("TimeoutError", (cause) => Effect.fail(new AuthUnavailable({ cause }))),
      );

      return response.error === null ? response.data : yield* toRequestError(response.error);
    });

    const remember = (user: Option.Option<User>) =>
      Option.match(user, {
        onNone: () => store.remove(SIGNED_IN_KEY),
        onSome: () => store.set(SIGNED_IN_KEY, "1"),
      }).pipe(Effect.ignore);

    const getSession = Effect.fn("Auth.getSession")(function* () {
      const response = yield* request((auth, fetchOptions) => auth.getSession({ fetchOptions }));
      const session = yield* decodeResponse(SessionResponse, response);
      const user = Option.map(session, ({ user }) => user);

      yield* remember(user);

      return user;
    });

    // Each change must fire a storage event, including a switch between two signed-in Users.
    const notify = Effect.suspend(() => store.set(sessionChangeKey, crypto.randomUUID())).pipe(Effect.ignore);

    // A sign-in can succeed while the browser refuses its cookie.
    const confirmSession = Effect.gen(function* () {
      yield* notify;
      const user = yield* getSession();

      return yield* Effect.fromOption(user, () => new CookiesBlocked());
    });

    const signIn = Effect.fn("Auth.signIn")(function* ({ email, password }: SignInCredentials) {
      yield* request((auth, options) =>
        auth.signIn.email({ email, password: Redacted.value(password) }, options),
      ).pipe(
        Effect.catchTag("AuthRejected", (error) =>
          Match.value(error.code).pipe(
            Match.when("INVALID_EMAIL_OR_PASSWORD", () => Effect.fail(new InvalidCredentials())),
            Match.orElse(() => Effect.fail(error)),
          ),
        ),
      );

      return yield* confirmSession;
    });

    const signUp = Effect.fn("Auth.signUp")(function* ({ name, email, password }: SignUpCredentials) {
      yield* request((auth, options) =>
        auth.signUp.email({ name, email, password: Redacted.value(password) }, options),
      ).pipe(
        Effect.catchTag("AuthRejected", (error) =>
          Match.value(error.code).pipe(
            Match.whenOr("USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", () =>
              Effect.fail(new EmailTaken()),
            ),
            Match.orElse(() => Effect.fail(error)),
          ),
        ),
      );

      return yield* confirmSession;
    });

    const signOut = Effect.fn("Auth.signOut")(function* () {
      const response = yield* request((auth, fetchOptions) => auth.signOut({ fetchOptions }));
      yield* decodeResponse(SignedOutResponse, response);

      yield* notify;
      yield* remember(Option.none());
    });

    return Auth.of({ getSession, signIn, signUp, signOut });
  }),
).pipe(Layer.provide([ViteConfigProviderLayer, BrowserStorageLayer]));
