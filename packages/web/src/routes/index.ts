import { Record, Schema } from "effect";
import { Route } from "effect/ui";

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
  AddPark: Route.make("/parks/add"),
  Location: Route.make("/parks/:id", { params: { id: Schema.String } }),
};

const publicRoutes = {
  Home: Route.make("/"),
  SignIn: Route.make("/auth/sign-in"),
  SignUp: Route.make("/auth/sign-up"),
  NotFound: Route.make("/*"),
};

export type Routes = typeof Routes.Type;
export const Routes = Route.union({ ...devRoutes, ...appRoutes, ...publicRoutes });

export const AppRouteKeys = Record.keys(appRoutes);
export const PublicRouteKeys = Record.keys(publicRoutes);
