import { Layer } from "effect";
import { layerHttp } from "effect/ui/html/HtmlServerHttp";
import { document } from "virtual:effect/ui/document";

import { App } from "../App.js";
import { ServerApiClientLayer } from "../lib/api/layer.js";
import { Auth } from "../lib/auth/service.js";
import { Routes } from "../routes/index.js";

export const prerender = [Routes.Home.href()];

export default layerHttp(App, { routes: Routes, document }).pipe(
  Layer.provide([Layer.mock(Auth, {}), ServerApiClientLayer]),
);
