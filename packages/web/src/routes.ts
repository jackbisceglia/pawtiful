import { Schema } from "effect";
import { Route } from "effect/ui";

const StorybookSearch = {
  theme: Schema.optional(Schema.Literals(["light", "dark"])),
  palette: Schema.optional(Schema.String),
};

export type AppRoute = typeof AppRoute.Type;
export const AppRoute = Route.union({
  Home: Route.make("/"),
  Location: Route.make("/locations/:id", { params: { id: Schema.String } }),
  StorybookIndex: Route.make("/storybook", { search: StorybookSearch }),
  Storybook: Route.make("/storybook/:story", {
    params: { story: Schema.String },
    search: StorybookSearch,
  }),
  NotFound: Route.make("/*"),
});

export type StorybookRoute = typeof StorybookRoute.Type;
export const StorybookRoute = AppRoute.subset(["StorybookIndex", "Storybook"]);
