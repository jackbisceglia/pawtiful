import { Option, Schema } from "effect";
import { Component, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { AppRoute, type StorybookRoute } from "./routes.js";

// A literal ternary on DEV lets Vite drop the storybook chunk from production builds.
const LazyStorybook = import.meta.env.DEV
  ? Option.some(
      Component.lazy("Storybook", () =>
        import("./storybook/Storybook.js").then((module) => module.Storybook),
      ),
    )
  : Option.none();

const HomePage = <M>(h: Html.H<M>) =>
  h.main.children(
    h.h1.children("Pawtiful"),
    h.p.children("Location-based visit coordination."),
  );

const NotFoundPage = <M>(h: Html.H<M>) =>
  h.main.children(h.h1.children("Not found"));

const StorybookPage = <M>(h: Html.H<M>, route: StorybookRoute) =>
  Option.match(LazyStorybook, {
    onNone: () => NotFoundPage(h),
    onSome: (Storybook) =>
      Storybook(h, {
        key: "storybook",
        props: { route },
        fallback: () => h.p.children("Loading storybook…"),
      }),
  });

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
  view: (h, route) =>
    AppRoute.match(route, {
      Home: () => HomePage(h),
      StorybookIndex: (route) => StorybookPage(h, route),
      Storybook: (route) => StorybookPage(h, route),
      NotFound: () => NotFoundPage(h),
    }),
});
