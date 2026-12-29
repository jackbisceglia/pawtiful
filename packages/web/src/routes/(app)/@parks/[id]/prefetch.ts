import { Option } from "effect";
import { Router } from "effect/ui";

import { LocationByIdQuery } from "../../../../lib/locations/by-id.query.js";
import { Routes } from "../../../index.js";
import { LocationPage } from "./page.js";

const LocationRoute = Routes.subset(["Location"]);

// Keep the lookup alive in the shell when navigation unmounts the list.
export const LocationPrefetchLayer = LocationByIdQuery.layer;

// Link intent only needs the public Location. The mounted page supplies the session.
export const prefetchLocation = Router.prefetch(LocationRoute, {
  Location: ({ params }) => [Router.page(LocationPage, { id: params.id, session: Option.none() })],
});
