import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Record, Schema } from "effect";
import { Route } from "effect/ui";

import { Day } from "../lib/visits/day.js";

const devRoutes = import.meta.env.DEV && {
  StorybookIndex: Route.make("/storybook", {
    search: { theme: Schema.optional(Schema.Literals(["light", "dark"])) },
  }),
  Storybook: Route.make("/storybook/:story", {
    params: { story: Schema.String },
    search: { theme: Schema.optional(Schema.Literals(["light", "dark"])) },
  }),
};

const appRoutes = {
  Dashboard: Route.make("/dashboard"),
  Profile: Route.make("/profile"),
  Locations: Route.make("/parks"),
  // Without a day, the page shows today at the park.
  Location: Route.make("/parks/:id", { params: { id: LocationId }, search: { day: Schema.optional(Day) } }),
};

const publicRoutes = {
  Flyer: Route.make("/parks/:id/flyer", { params: { id: LocationId } }),
  Home: Route.make("/"),
  SignIn: Route.make("/auth/sign-in"),
  SignUp: Route.make("/auth/sign-up"),
  NotFound: Route.make("/*"),
};

export type Routes = typeof Routes.Type;
export const Routes = Route.union({ ...devRoutes, ...appRoutes, ...publicRoutes });

export const AppRouteKeys = Record.keys(appRoutes);
export const PublicRouteKeys = Record.keys(publicRoutes);
