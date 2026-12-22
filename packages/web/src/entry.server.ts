import { layerHttp } from "effect/ui/html/HtmlServerHttp";
import { document } from "virtual:effect/ui/document";

import { App } from "./App.js";
import { Routes } from "./routes/index.js";

export const prerender = [Routes.Home.href()];

export default layerHttp(App, { routes: Routes, document });
