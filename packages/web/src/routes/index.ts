import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { domain } from "@pawtiful/infra/domain";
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
  Location: Route.make("/parks/:id", { params: { id: LocationId } }),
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

/** The production address of a page, for links that leave the app. A flyer printed from any other stage still works. */
export const publicUrl = (href: string) => new URL(href, `https://${domain.name}`).href;
