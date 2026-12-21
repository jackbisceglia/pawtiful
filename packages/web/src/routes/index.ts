import { Route } from "effect/ui";

import { AppRoutes } from "./app.js";
import { StorybookRoutes } from "./storybook.js";

export type AppRoute = typeof AppRoute.Type;
export const AppRoute = Route.union({
  ...AppRoutes,
  ...StorybookRoutes,
  NotFound: Route.make("/*"),
});

export type StorybookRoute = typeof StorybookRoute.Type;
export const StorybookRoute = AppRoute.subset(["StorybookIndex", "Storybook"]);
