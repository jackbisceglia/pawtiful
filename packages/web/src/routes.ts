import { QuarterHourUtcFromString } from "@pawtiful/core/lib/schema";
import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Schema } from "effect";
import { Route } from "effect/ui";

const StorybookSearch = {
  theme: Schema.optional(Schema.Literals(["light", "dark"])),
  palette: Schema.optional(Schema.String),
};

export type AppRoute = typeof AppRoute.Type;
export const AppRoute = Route.union({
  Home: Route.make("/"),
  Parks: Route.make("/parks"),
  Profile: Route.make("/profile"),
  Location: Route.make("/locations/:id", {
    params: { id: LocationId },
    search: { at: Schema.optional(QuarterHourUtcFromString) },
  }),
  StorybookIndex: Route.make("/storybook", { search: StorybookSearch }),
  Storybook: Route.make("/storybook/:story", {
    params: { story: Schema.String },
    search: StorybookSearch,
  }),
  NotFound: Route.make("/*"),
});

export type DemoRoute = typeof DemoRoute.Type;
export const DemoRoute = AppRoute.subset([
  "Home",
  "Parks",
  "Profile",
  "Location",
]);

export type StorybookRoute = typeof StorybookRoute.Type;
export const StorybookRoute = AppRoute.subset(["StorybookIndex", "Storybook"]);
