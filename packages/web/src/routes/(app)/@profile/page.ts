import { Option, Schema, String } from "effect";
import { Component, Head } from "effect/ui";
import { Html } from "effect/ui/html";

import { GuestList } from "../../../features/guests/list.component.js";
import { User } from "../../../lib/auth/schema.js";
import { ActiveGuestsQuery, activeGuests } from "../../../lib/guests/active.query.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";

export const ProfilePage = Html.component({
  name: "ProfilePage",
  props: Schema.Struct({ session: Schema.Option(User) }),
  queries: { guests: activeGuests },
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  head: () => [Head.title("Profile")],
  update: ($) => $.model,
  view: (h) =>
    h.main.class("page").attr("aria-label", "Profile").children(
      Option.match(h.props.session, {
        onNone: () => null,
        onSome: ({ name, email }) => [
          PageHead(h, { title: String.capitalize(name), meta: email }),
          GuestList(h, h.queries.guests),
        ],
      }),
    ),
}).pipe(Component.provide(ActiveGuestsQuery.layer));
