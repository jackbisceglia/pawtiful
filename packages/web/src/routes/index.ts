import { exactOptional } from "@pawtiful/core/lib/utils";
import { Record, Schema } from "effect";
import { Route } from "effect/ui";

import { StorybookRoutes } from "./storybook.js";

const appRoutes = {
  Dashboard: Route.make("/dashboard"),
  Profile: Route.make("/profile"),
  Locations: Route.make("/parks"),
  Location: Route.make("/parks/:id", { params: { id: Schema.String } }),
};

const publicRoutes = {
  Home: Route.make("/"),
  SignIn: Route.make("/auth/sign-in"),
  SignUp: Route.make("/auth/sign-up"),
  NotFound: Route.make("/*"),
};

const devRoutes = import.meta.env.DEV ? StorybookRoutes : undefined;

export type Routes = typeof Routes.Type;
export const Routes = Route.union({ ...appRoutes, ...publicRoutes, ...exactOptional(devRoutes, (routes) => routes) });

export const AppRouteKeys = Record.keys(appRoutes);
export const PublicRouteKeys = Record.keys(publicRoutes);
