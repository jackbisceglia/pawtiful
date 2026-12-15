import { EventsLayer } from "@pawtiful/core/modules/events/impl/layer";
import { GuestsLayer } from "@pawtiful/core/modules/guests/impl/layer";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import { UsersLayer } from "@pawtiful/core/modules/users/impl/layer";
import { VisitsLayer } from "@pawtiful/core/modules/visits/impl/layer";
import { Layer } from "effect";

const VisitsWithEventsLayer = VisitsLayer.pipe(Layer.provideMerge(EventsLayer));

/** Domain services backing the HTTP handlers; requires `Database` and `Id`. */
export const DomainLayer = Layer.mergeAll(
  UsersLayer,
  GuestsLayer,
  LocationsLayer,
).pipe(Layer.provideMerge(VisitsWithEventsLayer));
