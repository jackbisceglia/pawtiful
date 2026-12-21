import { Route } from "effect/ui";

import { AppRoutes } from "./app.js";
import { StorybookRoutes } from "./storybook.js";

export type Routes = typeof Routes.Type;
export const Routes = Route.union({
  ...AppRoutes,
  ...StorybookRoutes,
  NotFound: Route.make("/*"),
});
