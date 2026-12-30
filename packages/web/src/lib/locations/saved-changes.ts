import { Location, type LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import type { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Array, Option, Order, Schema } from "effect";

const SavedChange = Schema.Struct({ location: Location, saved: Schema.Boolean });
type Change = typeof SavedChange.Type;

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

type ViewerState = {
  readonly checkingSession: boolean;
  readonly userId: Option.Option<UserId>;
};

export const savedStatus = (location: LocationWithViewer, state: ViewerState) =>
  location.viewer.pipe(
    Option.filter(({ userId }) => state.checkingSession || Option.contains(state.userId, userId)),
    Option.map(({ saved }) => saved),
  );
