import { Effect, Layer, Schema } from "effect";
import { Router } from "effect/ui";
import { BrowserRouter, HtmlHydrate } from "effect/ui/html";

import { App } from "./App.js";
import { ApiClientLayer, BrowserHttpClientLayer } from "./lib/api/layer.js";
import { AuthLayer } from "./lib/auth/layer.js";
import { HomePreloadLayer } from "./lib/home-preload/layer.js";
import { Routes } from "./routes/index.js";

const container = document.getElementById("app");
const state = document.getElementById("state");
const decodeState = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)));

const PreloadLayer =
  location.pathname === Routes.Dashboard.href()
    ? HomePreloadLayer.pipe(Layer.provide(BrowserHttpClientLayer))
    : Layer.empty;

if (container !== null && state !== null) {
  const MainLayer = HtmlHydrate.hydrate(App, Router.props(Routes), container, decodeState(state.textContent)).pipe(
    Layer.provide([
      BrowserRouter.layer({ routes: Routes }),
      Layer.merge(AuthLayer, ApiClientLayer).pipe(Layer.provide(PreloadLayer)),
    ]),
  );

  Effect.runFork(Layer.launch(MainLayer));
}
