import { Effect, Layer, Schema } from "effect";
import { Router } from "effect/ui";
import { BrowserRouter, HtmlHydrate } from "effect/ui/html";

import { App } from "./App.js";
import { ApiClientLayer } from "./lib/api/layer.js";
import { AuthLayer } from "./lib/auth/layer.js";
import { LocationListQuery } from "./lib/locations/list.query.js";
import { Routes } from "./routes/index.js";

const container = document.getElementById("app");
const state = document.getElementById("state");
const decodeState = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)));

if (container !== null && state !== null) {
  const MainLayer = HtmlHydrate.hydrate(App, Router.props(Routes), container, decodeState(state.textContent)).pipe(
    Layer.provide([BrowserRouter.layer({ routes: Routes }), AuthLayer, LocationListQuery.layer]),
    Layer.provide(ApiClientLayer),
  );

  Effect.runFork(Layer.launch(MainLayer));
}
