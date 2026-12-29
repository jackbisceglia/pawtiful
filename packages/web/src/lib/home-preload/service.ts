import { Context, Effect, type Option } from "effect";
import type { HttpClientResponse } from "effect/http";

/** Holds replies to the requests Home sent before the session was known. Holds none unless a layer is provided. */
export const HomePreload = Context.Reference<{
  /** Gets the reply to a path and stops holding it. */
  readonly take: (path: string) => Effect.Effect<Option.Option<HttpClientResponse.HttpClientResponse>>;
  readonly discard: Effect.Effect<void>;
}>("@pawtiful/web/HomePreload", {
  defaultValue: () => ({ take: () => Effect.succeedNone, discard: Effect.void }),
});
