import { Record } from "effect";
import { Route } from "effect/ui";

import { AppRoutes } from "./app.js";
import { StorybookRoutes } from "./storybook.js";

export type SiteRoute = typeof SiteRoute.Type;
export const SiteRoute = Route.union({
  ...AppRoutes,
  ...StorybookRoutes,
  NotFound: Route.make("/*"),
});

export type StorybookRoute = typeof StorybookRoute.Type;
export const StorybookRoute = SiteRoute.subset(Record.keys(StorybookRoutes));
