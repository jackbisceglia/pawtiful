import { Layer, Option } from "effect";
import { Router } from "effect/ui";

import { LocationByIdQuery } from "../../../../lib/locations/by-id.query.js";
import { ScheduleQuery } from "../../../../lib/visits/schedule.query.js";
import { Routes } from "../../../index.js";
import { LocationPage } from "./page.js";

const LocationRoute = Routes.subset(["Location"]);

// Keep both lookups alive in the shell when navigation unmounts the list.
export const LocationPrefetchLayer = Layer.merge(LocationByIdQuery.layer, ScheduleQuery.layer);

export const prefetchLocation = Router.prefetch(LocationRoute, {
  Location: ({ params: { id }, search: { day } }) => [Router.page(LocationPage, { id, day, session: Option.none() })],
});
