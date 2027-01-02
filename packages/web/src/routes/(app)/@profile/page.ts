import { Guest } from "@pawtiful/core/modules/guests/contract/schema";
import { Option, Schema, String } from "effect";
import { Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { EditGuestSheet } from "../../../features/guests/edit-sheet.component.js";
import { GuestForm } from "../../../features/guests/form.component.js";
import { GuestList } from "../../../features/guests/list.component.js";
import { User } from "../../../lib/auth/schema.js";
import { ActiveGuestsQuery, activeGuests } from "../../../lib/guests/active.query.js";
import { PageHead } from "../../../lib/layout/page-head.component.js";
import { Sheet } from "../../../ui/Sheet.js";

const SHEET_ID = "add-dog";
const EDIT_SHEET_ID = "edit-dog";

const Message = UiSchema.TaggedEnum({
  AddPressed: {},
  SheetClosed: {},
  GuestAdded: {},
  GuestPressed: { guest: Guest },
  EditClosed: {},
});

export const ProfilePage = Html.component({
  name: "ProfilePage",
  props: Schema.Struct({ session: Schema.Option(User) }),
  queries: { guests: activeGuests },
  model: Schema.Struct({
    adding: Schema.Boolean,
    // The Guest as it was when pressed. It outlasts the open sheet, so its draft doesn't disappear while it closes.
    edit: Schema.Struct({ guest: Schema.Option(Guest), open: Schema.Boolean }),
  }),
  message: Message,
  restore: false,
  children: () => ({
    // Bound here, so closing the sheet doesn't cancel a dog that is still saving.
    guestForm: Component.child(GuestForm, { onEmit: { GuestAdded: () => Message.GuestAdded() } }),
  }),
}).make({
  init: () => ({ adding: false, edit: { guest: Option.none(), open: false } }),
  head: () => [Head.title("Profile")],
  update: {
    AddPressed: ($) => $.evolve({ adding: true }),
    SheetClosed: ($) => $.evolve({ adding: false }),
    GuestAdded: ($) => $.evolve({ adding: false }),
    GuestPressed: ($, { guest }) => $.evolve({ edit: { guest: Option.some(guest), open: true } }),
    EditClosed: ($) => $.evolve({ edit: (edit) => ({ ...edit, open: false }) }),
  },
  view: (h, { adding, edit }) =>
    h.main.class("page").attr("aria-label", "Profile").children(
      Option.match(h.props.session, {
        onNone: () => null,
        onSome: ({ name, email }) => [
          PageHead(h, { title: String.capitalize(name), meta: email }),
          GuestList(h, {
            guests: h.queries.guests,
            sheetId: SHEET_ID,
            onAdd: Message.AddPressed(),
            edit: {
              sheetId: EDIT_SHEET_ID,
              lastEdited: edit.guest,
              onPress: (guest) => Message.GuestPressed({ guest }),
            },
          }),
          Sheet(
            h,
            {
              id: SHEET_ID,
              open: adding,
              title: "Add a dog",
              description: "Other people will see your dog’s name and photo.",
              onClose: Message.SheetClosed(),
            },
            h.div.children(h.children.guestForm()),
          ),
          Option.match(edit.guest, {
            onNone: () => null,
            onSome: (guest) =>
              EditGuestSheet(h, {
                props: { id: EDIT_SHEET_ID, guest, open: edit.open },
                onEmit: { Closed: () => Message.EditClosed() },
              }),
          }),
        ],
      }),
    ),
}).pipe(Component.provide(ActiveGuestsQuery.layer));
