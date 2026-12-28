import type { LocationInput } from "../../schema.js";
import type { TownInput } from "./schema.js";

type RequiredKeys<T> = {
  [K in keyof T]-?: Record<never, never> extends Pick<T, K> ? never : K;
}[keyof T];

type LocationDetails = Omit<LocationInput, keyof TownInput | "address"> & {
  readonly address?: LocationInput["address"];
};

export const withState = <
  const S extends Partial<TownInput>,
  const T extends Omit<TownInput, RequiredKeys<S>> & Partial<TownInput>,
>(
  state: S,
  town: T,
) => ({
  ...state,
  ...town,
});

export const withTown = <
  const T extends TownInput,
  const D extends LocationDetails,
>(
  town: T,
  location: D,
) => ({
  ...town,
  ...location,
  address: location.address ?? null,
});
