import { expect, layer } from "@effect/vitest";
import { Database } from "@pawtiful/core/lib/database/service";
import {
  DatabaseTest,
  DatabaseTestUrl,
} from "@pawtiful/core/lib/database/testing";
import { IdLayer } from "@pawtiful/core/lib/id/service";
import { constraints as passwordConstraints } from "@pawtiful/core/modules/auth/contract/password";
import { EventsLayer } from "@pawtiful/core/modules/events/impl/layer";
import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Users } from "@pawtiful/core/modules/users/contract/service";
import { UsersLayer } from "@pawtiful/core/modules/users/impl/layer";
import { ConfigProvider, Effect, Layer, Redacted, Schema } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpEffect, HttpServerResponse } from "effect/http";

import { makeAuthInstance } from "../auth.js";

const TestLayer = UsersLayer.pipe(
  Layer.provide(EventsLayer),
  Layer.provideMerge(
    Layer.mergeAll(
      DatabaseTest(),
      IdLayer.pipe(Layer.provide(SecureRandom.layerWebCrypto)),
      ConfigProvider.layer(
        ConfigProvider.fromUnknown({
          AUTH_SECRET: "test-only-signup-secret-for-local-pglite",
          VITE_API_URL_BASE: "http://localhost:8080",
          VITE_WEB_URL_BASE: "http://localhost:3000",
        }),
      ),
    ),
  ),
);

const signUp = Effect.fnUntraced(function* (
  email: string,
  name: string,
  image?: string,
  password?: string,
) {
  const auth = yield* makeAuthInstance(Redacted.value(yield* DatabaseTestUrl));
  return yield* Effect.promise(() =>
    auth.client.api.signUpEmail({
      body: { email, name, image, password: password ?? "test-password" },
      asResponse: true,
    }),
  );
});

layer(TestLayer, { timeout: "30 seconds" })("Better Auth", (it) => {
  it.effect(
    "forwards the session cookie from typed signup through Auth.use",
    () =>
      Effect.gen(function* () {
        const auth = yield* makeAuthInstance(
          Redacted.value(yield* DatabaseTestUrl),
        );
        const email = "typed@example.com";
        const handler = HttpEffect.toWebHandler(
          auth
            .use((api) =>
              api.signUpEmail({
                body: { email, name: "Alice", password: "test-password" },
                returnHeaders: true,
              }),
            )
            .pipe(
              Effect.map(({ user }) => HttpServerResponse.text(user.email)),
            ),
        );

        const response = yield* Effect.promise(() =>
          handler(new Request("http://localhost:8080")),
        );
        expect(yield* Effect.promise(() => response.text())).toBe(email);
        expect(response.headers.getSetCookie()).toContainEqual(
          expect.stringContaining("session_token="),
        );
      }),
  );

  it.effect("creates readable profiles with and without a photo", () =>
    Effect.gen(function* () {
      const users = yield* Users;
      for (const [email, image] of [
        ["Alice@example.com", undefined],
        ["Bob@example.com", "https://example.com/photo.jpg"],
      ] as const) {
        const response = yield* signUp(email, " Alice ", image);
        expect(response.status).toBe(200);
        const { user } = yield* Schema.decodeUnknownEffect(
          Schema.Struct({ user: Schema.Struct({ id: UserId }) }),
        )(yield* Effect.promise(() => response.json()));
        expect(yield* users.get(user.id)).toMatchObject({
          displayName: "Alice",
          email: email.toLowerCase(),
          photo: image ?? null,
        });
      }
    }),
  );

  it.effect("rejects invalid profiles before inserting a User", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const email = "invalid@example.com";
      for (const [name, image] of [
        ["   ", undefined],
        ["A\0lice", undefined],
        ["Alice", "https://?"],
        ["Alice", "data:image/png;base64,A"],
        ["a".repeat(81), undefined],
        ["Alice", "http://example.com/photo.jpg"],
      ] as const) {
        const response = yield* signUp(email, name, image);
        expect(response.status).toBe(400);
      }
      expect(
        yield* database.query.usersTable.findFirst({ where: { email } }),
      ).toBeUndefined();
    }),
  );

  it.effect("limits new email addresses to 254 characters", () =>
    Effect.gen(function* () {
      const address = (length: number) =>
        "a".repeat(length - 12) + "@example.com";
      expect((yield* signUp(address(254), "Alice")).status).toBe(200);
      expect((yield* signUp(address(255), "Alice")).status).toBe(400);
    }),
  );

  it.effect("limits the length of a new password", () =>
    Effect.gen(function* () {
      for (const [length, status] of [
        [passwordConstraints.length.min - 1, 400],
        [passwordConstraints.length.min, 200],
        [passwordConstraints.length.max, 200],
        [passwordConstraints.length.max + 1, 400],
      ] as const) {
        const email = `length-${length.toString()}@example.com`;
        const response = yield* signUp(
          email,
          "Alice",
          undefined,
          "a".repeat(length),
        );

        expect(response.status).toBe(status);
      }
    }),
  );

  it.effect("signs in with a password and revokes the session on sign-out", () =>
    Effect.gen(function* () {
      const auth = yield* makeAuthInstance(
        Redacted.value(yield* DatabaseTestUrl),
      );

      const request = (path: string, body?: unknown, cookie = "") =>
        auth.handler(
          new Request("http://localhost:8080/api/auth/" + path, {
            headers: {
              origin: "http://localhost:3000",
              cookie,
              "content-type": "application/json",
            },
            ...(body === undefined
              ? {}
              : { method: "POST", body: JSON.stringify(body) }),
          }),
        );

      const session = Effect.fnUntraced(function* (cookie: string) {
        const response = yield* request("get-session", undefined, cookie);
        expect(response.status).toBe(200);

        return yield* Effect.promise(() => response.json());
      });

      const getCookie = (response: Response) => {
        expect(response.status).toBe(200);

        const cookie = response.headers.get("set-cookie") ?? "";
        expect(cookie).toContain("HttpOnly");
        expect(cookie).toContain("session_token=");

        return cookie.split(";")[0] ?? "";
      };

      const email = "returning@example.com";
      const password = "test-password";

      const signup = getCookie(
        yield* request("sign-up/email", { name: "Robin", email, password }),
      );
      expect(yield* session(signup)).toMatchObject({
        user: { name: "Robin", email },
      });

      expect((yield* request("sign-out", {}, signup)).status).toBe(200);
      expect(yield* session(signup)).toBeNull();

      expect(
        (yield* request("sign-in/email", { email, password: "wrong-password" }))
          .status,
      ).toBe(401);

      const signedIn = getCookie(
        yield* request("sign-in/email", { email, password }),
      );
      expect(yield* session(signedIn)).toMatchObject({ user: { email } });
    }),
  );
});
