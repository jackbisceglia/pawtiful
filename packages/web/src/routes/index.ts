import { Route } from "effect/ui";

import { storybookRoutes } from "./storybook.js";

export type AppRoute = typeof AppRoute.Type;
export const AppRoute = Route.union({
  Home: Route.make("/"),
  ...storybookRoutes,
  NotFound: Route.make("/*"),
});

export type StorybookRoute = typeof StorybookRoute.Type;
export const StorybookRoute = AppRoute.subset(["StorybookIndex", "Storybook"]);
