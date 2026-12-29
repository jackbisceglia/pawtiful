import { Location, LocationId, type LocationWithViewer } from "@pawtiful/core/modules/locations/contract/schema";
import type { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Array, Option, Order, Record, Schema } from "effect";

export const SavedChange = Schema.Struct({ location: Location, saved: Schema.Boolean });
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

// A page opened mid-save has no cached result to patch. Keep the latest tap until its refresh settles.
export const PendingChanges = Schema.Record(LocationId, Schema.Struct({
  ...SavedChange.fields,
  count: Schema.Int,
}));
type Pending = typeof PendingChanges.Type;

export const enqueue = (pending: Pending, change: Change) => {
  const id = change.location.id;
  const count = (pending[id]?.count ?? 0) + 1;

  return Record.set(pending, id, { ...change, count });
};

export const settle = (pending: Pending, id: LocationId): Pending => {
  const change = pending[id];
  if (!change || change.count === 1) return Record.remove(pending, id);

  return Record.set(pending, id, { ...change, count: change.count - 1 });
};
