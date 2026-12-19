import { Option, Schema } from "effect";
import { Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AppRoute, type StorybookRoute } from "./routes/index.js";

// A literal ternary on DEV lets Vite drop the storybook chunk from production builds.
const Storybook = import.meta.env.DEV
  ? Option.some(
      Component.lazy("Storybook", () =>
        import("./storybook/Storybook.js").then((module) => module.Storybook),
      ),
    )
  : Option.none();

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
    const storybook = (route: StorybookRoute) =>
      Option.match(Storybook, {
        onNone: () => notFound,
        onSome: (Page) =>
          Page(h, {
            key: "storybook",
            props: { route },
            fallback: () => h.p.children("Loading storybook…"),
          }),
      });
    return AppRoute.match(route, {
      Home: () =>
        h.main.children(
          h.h1.children("Pawtiful"),
          h.p.children("Location-based visit coordination."),
        ),
      StorybookIndex: storybook,
      Storybook: storybook,
      NotFound: () => notFound,
    });
  },
});
