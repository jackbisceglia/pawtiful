import {
  DatabaseTest,
  DatabaseTestUrl,
} from "@pawtiful/core/lib/database/testing";
import type { Database } from "@pawtiful/core/lib/database/service";
import { type Id, IdLayer } from "@pawtiful/core/lib/id/service";
import type { Guests } from "@pawtiful/core/modules/guests/contract/service";
import type { Locations } from "@pawtiful/core/modules/locations/contract/service";
import type { Users } from "@pawtiful/core/modules/users/contract/service";
import type { Visits } from "@pawtiful/core/modules/visits/contract/service";
import {
  Array,
  ConfigProvider,
  Context,
  Effect,
  Layer,
  Match,
  pipe,
  Predicate,
  Schema,
  type Scope,
  String as Str,
} from "effect";
import { SecureRandom } from "effect/crypto";
import {
  HttpEffect,
  HttpRouter,
  HttpServer,
  type HttpServerRequest,
} from "effect/http";

import { Auth } from "../auth/auth.js";
import { HttpApiLayer } from "../index.js";

export const API_ORIGIN = "http://localhost:8080";
export const WEB_ORIGIN = "http://localhost:3000";

/** Sends a Web request through the Worker’s HTTP layer. */
export class TestClient extends Context.Service<
  TestClient,
  (request: Request) => Effect.Effect<Response>
>()("@pawtiful/api/TestClient") {}

/** Serves the API with real Better Auth on PGlite and the given domain services. */
export const makeTestClientLayer = (
  services: Layer.Layer<
    Users | Guests | Locations | Visits,
    never,
    Database | Id
  >,
) =>
  Layer.effect(
    TestClient,
    Effect.gen(function* () {
      const url = yield* DatabaseTestUrl;
      const app = HttpApiLayer.pipe(
        Layer.provide([
          Layer.effect(Auth, Auth.make(Effect.succeed(url))),
          services,
          HttpServer.layerServices,
        ]),
      );
      const handler = HttpEffect.toWebHandlerWith<
        never,
        HttpServerRequest.HttpServerRequest | Scope.Scope
      >(yield* Effect.context())(yield* HttpRouter.toHttpEffect(app));

      return (request) => Effect.promise(() => handler(request));
    }),
  );

export const TestBaseLayer = Layer.mergeAll(
  DatabaseTest(),
  IdLayer.pipe(Layer.provide(SecureRandom.layerWebCrypto)),
  ConfigProvider.layer(
    ConfigProvider.fromUnknown({
      AUTH_SECRET: "test-only-http-secret-for-local-pglite",
      VITE_API_URL_BASE: API_ORIGIN,
      VITE_WEB_URL_BASE: WEB_ORIGIN,
    }),
  ),
);

export type TestResponse = {
  readonly status: number;
  readonly headers: Headers;
  readonly body: unknown;
};

const JsonBody = Schema.fromJsonString(Schema.Unknown);
const decodeJson = Schema.decodeSync(JsonBody);
const encodeJson = Schema.encodeSync(JsonBody);

export const send = Effect.fn("TestClient.send")(function* (
  method: string,
  path: string,
  options: { readonly body?: unknown; readonly cookie?: string } = {},
) {
  const client = yield* TestClient;

  const headers = new Headers({ origin: WEB_ORIGIN });
  if (Predicate.isNotUndefined(options.cookie)) {
    headers.set("cookie", options.cookie);
  }

  const body = Match.value(options.body).pipe(
    Match.when(undefined, () => null),
    Match.orElse(encodeJson),
  );
  if (Predicate.isNotNull(body)) {
    headers.set("content-type", "application/json");
  }

  const response = yield* client(
    new Request(`${API_ORIGIN}${path}`, {
      method,
      headers,
      body,
    }),
  );

  const text = yield* Effect.promise(() => response.text());
  const responseBody = Match.value(text).pipe(
    Match.when("", () => undefined),
    Match.orElse(decodeJson),
  );

  return {
    status: response.status,
    headers: response.headers,
    body: responseBody,
  };
});

export const cookieFrom = (response: TestResponse) =>
  pipe(
    response.headers.getSetCookie(),
    Array.map((cookie) => Str.split(cookie, ";")[0]),
    Array.join("; "),
  );

/** Signs up through the Better Auth passthrough and returns the session cookie. */
export const signUp = Effect.fn("TestClient.signUp")(function* (
  email: string,
  name: string,
) {
  const response = yield* send("POST", "/api/auth/sign-up/email", {
    body: { email, name, password: "test-password" },
  });
  if (response.status !== 200) {
    return yield* Effect.die(`Sign up failed with ${String(response.status)}`);
  }
  return cookieFrom(response);
});
