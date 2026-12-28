import type { Location } from "@pawtiful/core/modules/locations/contract/schema";

import type { RowGuest } from "../../ui/GuestAvatar.js";

export type LocationArt = "tree" | "hill" | "pond";

export type EventPreview = {
  readonly time: string;
  readonly yourGuest?: RowGuest;
  readonly otherGuests: readonly RowGuest[];
};

export type LocationPreview = {
  readonly id: string;
  readonly name: string;
  readonly address: string;
  readonly art: LocationArt;
  readonly day: string;
  readonly events: readonly EventPreview[];
};

export const toPreview = ({ id, title, address, city, region, zip }: Location): LocationPreview => ({
  id,
  name: title,
  address: [address, city, `${region} ${zip}`].filter(Boolean).join(", "),
  art: "tree",
  day: "Today",
  events: [],
});

/** Dashboard previews stay empty until the User's Visits are available. */
export const Locations: readonly LocationPreview[] = [];
