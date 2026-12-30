import type { Location, LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Predicate } from "effect";

export type LocationArt = "tree" | "hill" | "pond";

export type LocationPreview = {
  readonly id: LocationId;
  readonly name: string;
  readonly address: string;
  readonly art: LocationArt;
};

export const toPreview = ({ id, title, address, city, region, zip }: Location): LocationPreview => ({
  id,
  name: title,
  address: Array.join(Array.filter([address, city, `${region} ${zip}`], Predicate.isString), ", "),
  art: "tree",
});
