import { expect, layer } from "@effect/vitest";
import { Guests } from "@pawtiful/core/modules/guests/contract/service";
import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { UserNotFound } from "@pawtiful/core/modules/users/contract/errors";
import { Users } from "@pawtiful/core/modules/users/contract/service";
import { Visits } from "@pawtiful/core/modules/visits/contract/service";
import { Array, Effect, ErrorReporter, Layer, pipe, Schema } from "effect";

import { makeTestClientLayer, send, signUp, TestBaseLayer } from "./client.js";

const reported: Error[] = [];

const ServicesLayer = Layer.mergeAll(
  Layer.mock(Users, {
    get: (userId) => Effect.fail(new UserNotFound({ userId })),
  }),
  Layer.mock(Guests, {}),
  Layer.mock(Visits, {}),
  Layer.mock(Locations, {
    list: () =>
      Schema.decodeUnknownEffect(Schema.Array(Location))([{ id: "corrupt" }]),
  }),
);

const TestLayer = makeTestClientLayer(ServicesLayer).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      TestBaseLayer,
      ErrorReporter.layer([
        ErrorReporter.make(({ error }) => {
          reported.push(error);
        }),
      ]),
    ),
  ),
);

layer(TestLayer, { timeout: "30 seconds", excludeTestServices: true })(
  "HTTP API failures",
  (it) => {
    it.effect("hides unexpected failures behind an opaque 500", () =>
      Effect.gen(function* () {
        const response = yield* send("GET", "/api/locations");

        expect(response.status).toBe(500);
        expect(response.body).toBeUndefined();
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(
          pipe(
            reported,
            Array.map((error) => error.message),
            Array.join("\n"),
          ),
        ).toContain('["id"]');
      }),
    );

    it.effect("treats a session whose User is gone as signed out", () =>
      Effect.gen(function* () {
        const cookie = yield* signUp("stale@example.com", "Alice");
        const response = yield* send("GET", "/api/user", { cookie });

        expect(response.status).toBe(401);
        expect(response.headers.get("cache-control")).toBe("no-store");
      }),
    );
  },
);
