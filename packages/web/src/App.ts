import { Schema } from "effect";
import { Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AppRoute, type StorybookRoute } from "./routes.js";

// Dev-only: in a production build `import.meta.env.DEV` is `false`, so this
// is `undefined`, the dynamic import is dropped, and no storybook chunk ships.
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
    const storybook = (route: StorybookRoute) =>
      Storybook === undefined
        ? notFound
        : Storybook(h, {
            key: "storybook",
            props: { route },
            fallback: () => h.p.children("Loading storybook…"),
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
