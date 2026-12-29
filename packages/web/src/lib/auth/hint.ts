import { Effect, Layer, Option, Predicate } from "effect";
import { KeyValueStore } from "effect/persistence";

// index.html reads this key before the app loads.
const KEY = "pawtiful.authenticated";

// Reading `localStorage` throws when the browser blocks site data.
const BrowserStorageLayer = KeyValueStore.layerStorage(() => localStorage).pipe(
  Layer.catchCause(() => KeyValueStore.layerMemory),
);

const withStore = <A, E>(use: (store: KeyValueStore.KeyValueStore) => Effect.Effect<A, E>) =>
  Effect.flatMap(KeyValueStore.KeyValueStore, use).pipe(Effect.option, Effect.provide(BrowserStorageLayer));

/** Whether this browser was last signed in. Only the session check knows for sure. */
export const SignedInHint = {
  get: withStore((store) => store.get(KEY)).pipe(Effect.map(Option.exists(Predicate.isNotUndefined))),
  set: Effect.asVoid(withStore((store) => store.set(KEY, "1"))),
  clear: Effect.asVoid(withStore((store) => store.remove(KEY))),
};
