import { Boolean } from "effect";

export const ariaBoolean = (value: boolean) =>
  Boolean.match(value, { onTrue: () => "true" as const, onFalse: () => "false" as const });

export const ariaBusy = (loading: boolean) =>
  Boolean.match(loading, { onTrue: () => "true" as const, onFalse: () => undefined });
