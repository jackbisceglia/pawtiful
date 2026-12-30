import { Option } from "effect";
import { Router } from "effect/ui";

import { LocationByIdQuery } from "../../../../lib/locations/by-id.query.js";
import { Routes } from "../../../index.js";
import { LocationPage } from "./page.js";

const LocationRoute = Routes.subset(["Location"]);

// Keep the lookup alive in the shell when navigation unmounts the list.
export const LocationPrefetchLayer = LocationByIdQuery.layer;

export const prefetchLocation = Router.prefetch(LocationRoute, {
  Location: ({ params: { id }, search: { day } }) => [
    Router.page(LocationPage, { id, day, session: Option.none(), signingIn: false }),
  ],
});
