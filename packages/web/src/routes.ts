import { Schema } from "effect";
import { Route } from "effect/ui";

const CoreRoutes = {
  Home: Route.make("/"),
};

const StorybookRoutes = {
  StorybookIndex: Route.make("/storybook", {
    search: { theme: Schema.optional(Schema.Literals(["light", "dark"])) },
  }),
  Storybook: Route.make("/storybook/:story", {
    params: { story: Schema.String },
    search: { theme: Schema.optional(Schema.Literals(["light", "dark"])) },
  }),
};

export type AppRoute = typeof AppRoute.Type;
export const AppRoute = Route.union({
  ...CoreRoutes,
  ...StorybookRoutes,
  NotFound: Route.make("/*"),
});

export type StorybookRoute = typeof StorybookRoute.Type;
export const StorybookRoute = AppRoute.subset(["StorybookIndex", "Storybook"]);
