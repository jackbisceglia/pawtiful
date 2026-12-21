import { Schema } from "effect";
import { Route } from "effect/ui";

export const StorybookRoutes = {
  StorybookIndex: Route.make("/storybook", {
    search: { theme: Schema.optional(Schema.Literals(["light", "dark"])) },
  }),
  Storybook: Route.make("/storybook/:story", {
    params: { story: Schema.String },
    search: { theme: Schema.optional(Schema.Literals(["light", "dark"])) },
  }),
};
