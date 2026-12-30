import { Option, Schema, String } from "effect";
import { Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { GuestForm } from "../../../features/guests/form.component.js";
import { GuestList } from "../../../features/guests/list.component.js";
import { User } from "../../../lib/auth/schema.js";
import { ActiveGuestsQuery, activeGuests } from "../../../lib/guests/active.query.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";
import { Sheet } from "../../../ui/Sheet.js";

const SHEET_ID = "add-dog";

const Message = UiSchema.TaggedEnum({ AddPressed: {}, SheetClosed: {}, GuestAdded: {} });

export const ProfilePage = Html.component({
  name: "ProfilePage",
  props: Schema.Struct({ session: Schema.Option(User) }),
  queries: { guests: activeGuests },
  model: Schema.Struct({ sheet: Schema.Struct({ open: Schema.Boolean, count: Schema.Finite }) }),
  message: Message,
  restore: false,
  children: ($) => ({
    // Bound here, so closing the sheet doesn't cancel a dog that is still saving.
    guestForm: Component.child(GuestForm, {
      key: $.model.sheet.count.toString(),
      onEmit: { GuestAdded: () => Message.GuestAdded() },
    }),
  }),
}).make({
  init: () => ({ sheet: { open: false, count: 0 } }),
  head: () => [Head.title("Profile")],
  update: {
    // A new count starts an empty form.
    AddPressed: ($) => $.evolve({ sheet: ({ count }) => ({ open: true, count: count + 1 }) }),
    SheetClosed: ($) => $.evolve({ sheet: ({ count }) => ({ open: false, count }) }),
    GuestAdded: ($) => $.evolve({ sheet: ({ count }) => ({ open: false, count }) }),
  },
  view: (h, { sheet }) =>
    h.main.class("page").attr("aria-label", "Profile").children(
      Option.match(h.props.session, {
        onNone: () => null,
        onSome: ({ name, email }) => [
          PageHead(h, { title: String.capitalize(name), meta: email }),
          GuestList(h, { guests: h.queries.guests, sheetId: SHEET_ID, onAdd: Message.AddPressed() }),
          Sheet(
            h,
            {
              id: SHEET_ID,
              open: sheet.open,
              title: "Add a dog",
              description: "Other people will see your dog’s name and photo.",
              onClose: Message.SheetClosed(),
            },
            h.div.children(h.children.guestForm()),
          ),
        ],
      }),
    ),
}).pipe(Component.provide(ActiveGuestsQuery.layer));
