import type { Location, LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import type { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Array, Option, Order } from "effect";

type Change = { readonly location: Location; readonly saved: boolean };

export const applyToViewer = (item: LocationWithViewer, userId: UserId, change: Change) => {
  if (item.id !== change.location.id) return item;

  return {
    ...item,
    viewer: Option.map(item.viewer, (viewer) =>
      viewer.userId === userId ? { ...viewer, saved: change.saved } : viewer,
    ),
  };
};

export const applyToSaved = (items: readonly Location[], { location, saved }: Change) => {
  const matches = (item: Location) => item.id === location.id;
  if (Array.some(items, matches) === saved) return items;

  return saved
    ? Array.sortWith(Array.append(items, location), (item) => item.title, Order.String)
    : Array.filter(items, (item) => !matches(item));
};
