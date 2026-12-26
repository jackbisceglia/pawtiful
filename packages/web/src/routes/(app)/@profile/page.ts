import { Option, Schema } from "effect";
import { Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { User } from "../../../lib/auth/schema.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";

export const ProfilePage = Html.component({
  name: "ProfilePage",
  props: Schema.Struct({ session: Schema.Option(User) }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  head: () => [Head.title("Profile")],
  update: ($) => $.model,
  view: (h) =>
    h.main
      .class("page")
      .attr("aria-label", "Profile")
      .children(Option.isSome(h.props.session) && PageHead(h, { title: "Profile" })),
});
