import { Schema } from "effect";
import { Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Demo } from "./demo/Demo.js";
import { AppRoute, type DemoRoute, type StorybookRoute } from "./routes.js";

// Vite drops the lazy import and the Storybook chunk in production.
const Storybook = import.meta.env.DEV
  ? Component.lazy("Storybook", () =>
      import("./storybook/Storybook.js").then((module) => module.Storybook),
    )
  : undefined;

const AppMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } });

export const App = Html.component({
  name: "PawtifulApp",
  props: Schema.Struct({ route: AppRoute }),
  model: AppRoute,
  message: AppMessage,
}).make({
  init: ($) => $.props.route,
  update: (_, message) => message.route,
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model, (route) =>
      AppMessage.ChangedRoute({ route }),
    ),
  ],
  view: (h, route) => {
    const notFound = h.main.children(h.h1.children("Not found"));
    const demo = (route: DemoRoute) =>
      Demo(h, { key: AppRoute.printPath(route), props: { route } });
    const storybook = (route: StorybookRoute) =>
      Storybook === undefined
        ? notFound
        : Storybook(h, {
            key: "storybook",
            props: { route },
            fallback: () => h.p.children("Loading storybook…"),
          });
    return AppRoute.match(route, {
      Home: demo,
      Parks: demo,
      Profile: demo,
      Location: demo,
      StorybookIndex: storybook,
      Storybook: storybook,
      NotFound: () => notFound,
    });
  },
});
