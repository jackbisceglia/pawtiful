import { Locations } from "@pawtiful/catalog/locations";
import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Array, Option } from "effect";

export const robinId = UserId.make("00000000-0000-4000-8000-000000000001");
export const samId = UserId.make("00000000-0000-4000-8000-000000000002");

const griggs = Option.getOrThrow(Array.head(Locations));

export const griggsPark = {
  ...griggs,
  id: LocationId.make(griggs.id),
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

type LocationsFixture = readonly { readonly id: string }[];

/** Answers public and saved Location reads, including a 404 for an unknown Location. */
export const locationResponse = (url: string | URL, locations: LocationsFixture, saved?: LocationsFixture, viewerId = robinId) => {
  const withViewer = (location: LocationsFixture[number]) => ({
    ...location,
    viewer: saved === undefined ? null : {
      userId: viewerId,
      saved: Array.some(saved, (item) => item.id === location.id),
    },
  });

  const id = new URL(url).pathname.split("/")[3];
  if (id === undefined) return Response.json(Array.map(locations, withViewer));
  if (id === "saved") return Response.json(saved ?? []);

  return Option.match(Array.findFirst(locations, (location) => location.id === id), {
    onNone: () => Response.json({ _tag: "LocationNotFound", locationId: id }, { status: 404 }),
    onSome: (location) => Response.json(withViewer(location)),
  });
};
