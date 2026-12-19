import { Boolean } from "effect";

/** A boolean as an ARIA state value. */
export const ariaBoolean = (value: boolean) =>
  Boolean.match(value, { onTrue: () => "true" as const, onFalse: () => "false" as const });

/** `aria-busy` while loading, absent otherwise. */
export const ariaBusy = (loading: boolean) =>
  Boolean.match(loading, { onTrue: () => "true" as const, onFalse: () => undefined });
