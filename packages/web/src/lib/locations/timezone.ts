import { Locations } from "@pawtiful/catalog/locations";
import type { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, DateTime, Option } from "effect";

/** The park's day can differ from the browser's while the Location request is in flight. */
export const catalogTimezone = (id: LocationId) =>
  Array.findFirst(Locations, (location) => location.id === id).pipe(
    Option.flatMap(({ timezone }) => DateTime.zoneMakeNamed(timezone)),
  );
