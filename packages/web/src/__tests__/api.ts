import { Locations } from "@pawtiful/catalog/locations";
import type { Guest } from "@pawtiful/core/modules/guests/contract/schema";
import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Array, Option } from "effect";

export const robinId = UserId.make("00000000-0000-4000-8000-000000000001");
export const samId = UserId.make("00000000-0000-4000-8000-000000000002");

const griggsLocationId = "71P7DywiePQt";
const griggs = Option.getOrThrow(
  Array.findFirst(Locations, (location) => location.id === griggsLocationId),
);

export const griggsPark = {
  ...griggs,
  id: LocationId.make(griggs.id),
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
};

type LocationsFixture = readonly { readonly id: string }[];

/** Answers public and saved Location reads, including a 404 for an unknown Location. Every day is empty. */
export const locationResponse = (url: string | URL, locations: LocationsFixture, saved?: LocationsFixture, viewerId = robinId) => {
  if (new URL(url).pathname === "/api/visits") return Response.json([]);

  const withViewer = (location: LocationsFixture[number]) => ({
    ...location,
    viewer: saved === undefined ? null : {
      userId: viewerId,
      saved: Array.some(saved, (item) => item.id === location.id),
    },
  });

  const [, , , id, child] = new URL(url).pathname.split("/");
  if (id === undefined) return Response.json(Array.map(locations, withViewer));
  if (id === "saved") return Response.json(saved ?? []);

  if (child === "events") return Response.json([]);

  return Option.match(Array.findFirst(locations, (location) => location.id === id), {
    onNone: () => Response.json({ _tag: "LocationNotFound", locationId: id }, { status: 404 }),
    onSome: (location) => Response.json(withViewer(location)),
  });
};

export const guestNamed = (name: string): typeof Guest.Encoded => ({
  id: crypto.randomUUID(),
  userId: robinId,
  name,
  photo: `https://example.com/${name}.jpg`,
  archivedAt: null,
  ...visitedAt,
});

type VisitFixture = {
  readonly user: { readonly id: string; readonly displayName: string; readonly photo: string | null };
  readonly guests: readonly { readonly id: string; readonly name: string; readonly photo: string }[];
};

const visitedAt = { createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" };

/** An implicit Event at Griggs Park, as the API lists it. */
export const eventAt = (startsAt: string, visits: readonly VisitFixture[]) => ({
  id: crypto.randomUUID(),
  _tag: "implicit",
  locationId: griggsPark.id,
  startsAt,
  details: { _tag: "implicit" },
  ...visitedAt,
  visits: Array.map(visits, (visit) => ({
    ...visit,
    visitId: crypto.randomUUID(),
    createdAt: visitedAt.createdAt,
  })),
});
