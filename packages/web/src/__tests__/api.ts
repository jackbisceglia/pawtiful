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

type LocationsFixture = readonly { readonly id: string }[];

/** Answers public and saved Location reads, including a 404 for an unknown Location. */
export const locationResponse = (url: string | URL, locations: LocationsFixture, saved: LocationsFixture = []) => {
  const id = new URL(url).pathname.split("/")[3];
  if (id === undefined) return Response.json(locations);
  if (id === "saved") return Response.json(saved);

  return Option.match(Array.findFirst(locations, (location) => location.id === id), {
    onNone: () => Response.json({ _tag: "LocationNotFound", locationId: id }, { status: 404 }),
    onSome: (location) => Response.json(location),
  });
};
