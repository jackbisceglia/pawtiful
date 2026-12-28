import type { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Predicate } from "effect";

/** A Location's address on one line. */
export const addressOf = ({ address, city, region, zip }: Location) =>
  Array.join(Array.filter([address, city, `${region} ${zip}`], Predicate.isString), ", ");
