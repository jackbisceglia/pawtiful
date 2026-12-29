import { Api } from "@pawtiful/core/modules/api/contract";
import { Effect, Fiber, Layer, MutableHashMap, Option } from "effect";
import { HttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";

import { SignedInHint } from "../auth/hint.js";
import { HomePreload } from "./service.js";

const urls = HttpApiClient.urlBuilder(Api);

const paths = [
  urls.visits.listUpcoming(),
  urls.locations.listSaved(),
  urls.guests.list({ query: { status: "active" } }),
];

/** Requests Home's private data without waiting to learn who is signed in. The API goes by the session cookie. */
export const HomePreloadLayer = Layer.effect(
  HomePreload,
  Effect.gen(function* () {
    const http = HttpClient.filterStatusOk(yield* HttpClient.HttpClient);
    const signedIn = yield* SignedInHint.get;

    const replies = MutableHashMap.fromIterable(
      yield* Effect.forEach(signedIn ? paths : [], (path) =>
        Effect.map(Effect.forkScoped(http.get(path)), (reply) => [path, reply] as const),
      ),
    );
    const discard = Effect.sync(() => MutableHashMap.clear(replies));

    // Home reads these as soon as the session is known. Any later, and they could be out of date.
    yield* Effect.forkScoped(Effect.delay(discard, "10 seconds"));

    return {
      take: Effect.fnUntraced(function* (path) {
        const reply = MutableHashMap.get(replies, path);
        MutableHashMap.remove(replies, path);

        return yield* Option.match(reply, {
          onNone: () => Effect.succeedNone,
          onSome: (reply) => Effect.option(Fiber.join(reply)),
        });
      }),
      discard,
    };
  }),
);
