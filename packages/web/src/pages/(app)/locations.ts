import type { RowGuest } from "../../components/GuestAvatar.js";
import type { LocationArt } from "../../components/LocationTile.js";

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

/** The Locations every page shows. Empty until the API provides them. */
export const Locations: readonly LocationPreview[] = [];
