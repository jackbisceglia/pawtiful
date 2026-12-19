import { Schema } from "effect";
import { Route } from "effect/ui";

const search = {
  theme: Schema.optional(Schema.Literals(["light", "dark"])),
};

export const storybookRoutes = {
  StorybookIndex: Route.make("/storybook", { search }),
  Storybook: Route.make("/storybook/:story", {
    params: { story: Schema.String },
    search,
  }),
};
