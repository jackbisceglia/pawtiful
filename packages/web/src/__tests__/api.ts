import { Locations } from "@pawtiful/catalog/locations";
import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, Option } from "effect";

const griggs = Option.getOrThrow(Array.head(Locations));

export const griggsPark = {
  ...griggs,
  id: LocationId.make(griggs.id),
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

/** Answers the Location endpoints as the API does: the list, one Location, or a 404. */
export const locationResponse = (url: string | URL, locations: readonly { readonly id: string }[]) => {
  const id = new URL(url).pathname.split("/")[3];
  if (id === undefined) return Response.json(locations);

  return Option.match(Array.findFirst(locations, (location) => location.id === id), {
    onNone: () => Response.json({ _tag: "LocationNotFound", locationId: id }, { status: 404 }),
    onSome: (location) => Response.json(location),
  });
};
