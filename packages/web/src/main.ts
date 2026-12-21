import "./styles/global.css";

import { Effect, Layer } from "effect";
import { Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";

import { App } from "./App.js";
import { AppRoute } from "./routes/index.js";

const container = document.getElementById("app");

if (container !== null) {
  const Main = BrowserHost.mount(App, Router.props(AppRoute), container).pipe(
    Layer.provide(BrowserRouter.layer({ routes: AppRoute })),
  );
  Effect.runFork(Layer.launch(Main));
}
