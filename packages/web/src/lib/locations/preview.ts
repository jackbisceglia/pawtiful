import type { Location, LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Predicate } from "effect";

import type { RowGuest } from "../../ui/GuestAvatar.js";

export type LocationArt = "tree" | "hill" | "pond";

export type EventPreview = {
  readonly time: string;
  readonly yourGuest?: RowGuest;
  readonly otherGuests: readonly RowGuest[];
};

export type LocationPreview = {
  readonly id: LocationId;
  readonly name: string;
  readonly address: string;
  readonly art: LocationArt;
  readonly day: string;
  readonly events: readonly EventPreview[];
};

export const toPreview = ({ id, title, address, city, region, zip }: Location): LocationPreview => ({
  id,
  name: title,
  address: Array.join(Array.filter([address, city, `${region} ${zip}`], Predicate.isString), ", "),
  art: "tree",
  day: "Today",
  events: [],
});

/** Location previews for the dashboard, pending the User’s Visits. */
export const Locations: readonly LocationPreview[] = [];
