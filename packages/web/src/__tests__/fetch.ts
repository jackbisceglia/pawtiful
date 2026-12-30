import { Effect, Schema } from "effect";
import { vi } from "vitest";

export type Respond = (request: Request) => Effect.Effect<Response>;

/** Answers what the app sends with `fetch`. */
export const stubFetch = (respond: Respond) =>
  vi.stubGlobal("fetch", (url: URL, options: RequestInit) => Effect.runPromise(respond(new Request(url, options))));

/** Reads a request's JSON through its contract. A body the API would refuse fails the test. */
export const decodeBody = Effect.fnUntraced(function* <A, I>(schema: Schema.Codec<A, I>, request: Request) {
  const body: unknown = yield* Effect.promise(() => request.json());

  return yield* Schema.decodeUnknownEffect(schema)(body);
}, Effect.orDie);
