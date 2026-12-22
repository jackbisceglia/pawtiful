import { Route } from "effect/ui";

import { StorybookRoutes } from "./storybook.js";

const publicRoutes = {
  Home: Route.make("/"),
  SignIn: Route.make("/auth/sign-in"),
  SignUp: Route.make("/auth/sign-up"),
  ...StorybookRoutes,
  NotFound: Route.make("/*"),
};

export type Routes = typeof Routes.Type;
export const Routes = Route.union(publicRoutes);
