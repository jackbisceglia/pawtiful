import { Layer, Schema } from "effect";
import { layerHttp } from "effect/ui/html/HtmlServerHttp";
import { document } from "virtual:effect/ui/document";

import { App } from "./App.js";
import { Auth } from "./lib/auth/service.js";
import { Routes } from "./routes/index.js";

export const prerender = [Routes.Home.href()];

// Storybook only exists in development.
const MissingRoute = Routes.subset(import.meta.env.DEV ? ["NotFound"] : ["NotFound", "StorybookIndex", "Storybook"]);

export default layerHttp(App, {
  routes: Routes,
  document,
  status: (route) => (Schema.is(MissingRoute)(route) ? 404 : 200),
}).pipe(
  // Pages render without a session, and the real layer needs an API address that some builds lack.
  Layer.provide(Layer.mock(Auth, {})),
);
