import { Option, Schema } from "effect";
import { Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { AddParkForm } from "../../../../features/locations/add.component.js";
import { User } from "../../../../lib/auth/schema.js";
import { PageHead } from "../../../../lib/layout/page-head.component.js";

export const AddParkPage = Html.component({
  name: "AddParkPage",
  props: Schema.Struct({ session: Schema.Option(User) }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  head: ({ props }) => [
    Head.title(
      Option.exists(props.session, (user) => user.canCreateLocation === true) ? "Add park" : "Page not found",
    ),
  ],
  update: ($) => $.model,
  view: (h) =>
    Option.match(h.props.session, {
      onNone: () => h.main,
      onSome: (user) =>
        user.canCreateLocation === true
          ? h.main.class("page").children(PageHead(h, { title: "Add park" }), AddParkForm(h, {}))
          : h.main.class("page").children(PageHead(h, { title: "Page not found" })),
    }),
});
