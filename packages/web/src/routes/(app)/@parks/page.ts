import { Schema } from "effect";
import { Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { LocationList } from "../../../features/locations/list.component.js";
import { User } from "../../../lib/auth/schema.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";

export const LocationsPage = Html.component({
  name: "LocationsPage",
  props: Schema.Struct({ session: Schema.Option(User) }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  head: () => [Head.title("Parks")],
  update: ($) => $.model,
  view: (h) => h.main.class("page").children(PageHead(h, { title: "Parks" }), LocationList(h, {})),
});
