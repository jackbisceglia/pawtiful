import { Schema } from "effect";
import { Html } from "effect/ui/html";

import { Storybook } from "../../storybook/Storybook.js";
import { Routes } from "../index.js";

export type DevRoute = typeof DevRoute.Type;
const DevRoute = Routes.subset(["StorybookIndex", "Storybook"]);

export const DevPage = Html.component({
  name: "DevPage",
  props: Schema.Struct({ route: DevRoute }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    DevRoute.match(h.props.route, {
      StorybookIndex: (route) => Storybook(h, { key: "storybook", props: { route } }),
      Storybook: (route) => Storybook(h, { key: "storybook", props: { route } }),
    }),
});
