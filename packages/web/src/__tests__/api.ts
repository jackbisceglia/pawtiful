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

/** Answers public and saved Location reads, including a 404 for an unknown Location. Every day is empty, and the User has no Guests or Visits. */
export const locationResponse = (url: string | URL, locations: LocationsFixture, saved: LocationsFixture = []) => {
  const [, , resource, id, child] = new URL(url).pathname.split("/");
  if (resource === "guests" || resource === "visits") return Response.json([]);
  if (id === undefined) return Response.json(locations);
  if (id === "saved") return Response.json(saved);

  if (child === "events") return Response.json([]);

  return Option.match(Array.findFirst(locations, (location) => location.id === id), {
    onNone: () => Response.json({ _tag: "LocationNotFound", locationId: id }, { status: 404 }),
    onSome: (location) => Response.json(location),
  });
};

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
