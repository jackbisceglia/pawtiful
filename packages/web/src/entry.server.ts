import { Layer } from "effect";
import { layerHttp } from "effect/ui/html/HtmlServerHttp";
import { document } from "virtual:effect/ui/document";

import { App } from "./App.js";
import { Auth } from "./lib/auth/service.js";
import { Locations } from "./lib/locations/service.js";
import { Routes } from "./routes/index.js";

export const prerender = [Routes.Home.href()];

export default layerHttp(App, { routes: Routes, document }).pipe(
  // Pages render without a session, and the real layer needs an API address that some builds lack.
  Layer.provide([Layer.mock(Auth, {}), Layer.mock(Locations, {})]),
);
