import "./styles/global.css";

import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";

import { App } from "./App.js";
import { SiteRoute } from "./routes/index.js";

const container = document.getElementById("app");

if (container !== null) {
  const Main = BrowserHost.mount(App, Router.props(SiteRoute), container).pipe(
    Layer.provide(BrowserRouter.layer({ routes: SiteRoute })),
  );
  Effect.runFork(Layer.launch(Main));
}
