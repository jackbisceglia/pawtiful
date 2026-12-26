import { Option, Schema } from "effect";
import { Component, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { LandingPage } from "./routes/(marketing)/landing/page.js";
import { Routes } from "./routes/index.js";
import { NotFoundPage } from "./routes/not-found.js";
import type { StorybookRoute } from "./storybook/Storybook.js";

const LazyStorybook = import.meta.env.DEV
  ? Option.some(
      Component.lazy("Storybook", () =>
        import("./storybook/Storybook.js").then((module) => module.Storybook),
      ),
    )
  : Option.none();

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

const AppMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: Routes } });

export const App = Html.component({
  name: "PawtifulApp",
  props: Schema.Struct({ route: Routes }),
  model: Routes,
  message: AppMessage,
}).make({
  init: ($) => $.props.route,
  update: (_, message) => message.route,
  head: () => [Head.title("Pawtiful"), Head.titleTemplate((title) => `${title} · Pawtiful`)],
  subscriptions: ({ model }) => [
    Router.subscription(Routes, model, (route) =>
      AppMessage.ChangedRoute({ route }),
    ),
  ],
  view: (h, route) =>
    Routes.match(route, {
      Home: () => LandingPage(h, {}),
      StorybookIndex: (route) => StorybookPage(h, route),
      Storybook: (route) => StorybookPage(h, route),
      SignIn: () => NotFoundPage(h),
      SignUp: () => NotFoundPage(h),
      Locations: () => NotFoundPage(h),
      Location: () => NotFoundPage(h),
      Dashboard: () => NotFoundPage(h),
      Profile: () => NotFoundPage(h),
      NotFound: () => NotFoundPage(h),
    }),
});
