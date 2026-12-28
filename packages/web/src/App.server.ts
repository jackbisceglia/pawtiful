import { Effect, Layer } from "effect";

import { Auth } from "./lib/auth/service.js";
import { LocationListQuery } from "./lib/locations/list.query.js";

// App routes render the session splash until hydration. Prerendering needs no API URL.
export const ServerAppLayer = Layer.merge(
  Layer.mock(Auth, {}),
  LocationListQuery.toLayer(() => Effect.die("Location queries must run in the browser")),
);
