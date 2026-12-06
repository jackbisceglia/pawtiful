import "./styles/global.css";

import { Effect, Layer } from "effect";
import { BrowserHost } from "effect/ui/html";

import { App } from "./App.js";

const container = document.getElementById("app");

if (container !== null) {
  const Main = BrowserHost.mount(App, {}, container);
  Effect.runFork(Layer.launch(Main));
}
