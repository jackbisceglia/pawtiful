import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { type Query, Router } from "effect/ui";

import type { Session } from "../../../../lib/auth/session.query.js";
import { LocationByIdQuery } from "../../../../lib/locations/by-id.query.js";
import { Routes } from "../../../index.js";
import { LocationPage } from "./page.js";

const LocationRoute = Routes.subset(["Location"]);

// Keep the lookup alive in the shell when navigation unmounts the list.
export const LocationPrefetchLayer = LocationByIdQuery.layer;

export const prefetchLocation = (session: Query.Result<typeof Session>) =>
  Router.prefetch(LocationRoute, {
    Location: ({ params }) => [
      Router.page(LocationPage, { id: params.id, session: Option.flatten(AsyncResult.value(session)) }),
    ],
  });
