import { expect, layer } from "@effect/vitest";
import { Database } from "@pawtiful/core/lib/database/service";
import {
  DatabaseTest,
  DatabaseTestUrl,
} from "@pawtiful/core/lib/database/testing";
import { IdLayer } from "@pawtiful/core/lib/id/service";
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
) {
  const auth = yield* makeAuthInstance(Redacted.value(yield* DatabaseTestUrl));
  return yield* Effect.promise(() =>
    auth.client.api.signUpEmail({
      body: { email, name, image, password: "test-password" },
      asResponse: true,
    }),
  );
});

layer(TestLayer, { timeout: "30 seconds" })("Better Auth signup", (it) => {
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
});
