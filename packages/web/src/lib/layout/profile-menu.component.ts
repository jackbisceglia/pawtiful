import { Schema } from "effect";
import { Command, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Menu } from "effect/ui/kit";

import { Routes } from "../../routes/index.js";
import { ariaBusy } from "../../ui/aria.js";
import { Avatar } from "../../ui/Avatar.js";
import { Icon } from "../../ui/Icon.js";
import { User } from "../auth/schema.js";

const Message = UiSchema.TaggedEnum({ MenuOpened: {}, MenuClosed: {}, ProfileSpaceKeyPressed: {}, SignOutClicked: {} });

const Events = UiSchema.TaggedEnum({ SignOutRequested: {} });

export const ProfileMenu = Html.component({
  name: "ProfileMenu",
  props: Schema.Struct({ user: User, signingOut: Schema.Boolean }),
  model: Schema.Struct({ open: Schema.Boolean }),
  message: Message,
  events: Events,
  restore: false,
}).make({
  init: () => ({ open: false }),
  update: {
    MenuOpened: () => ({ open: true }),
    MenuClosed: () => ({ open: false }),
    ProfileSpaceKeyPressed: ($) => $.run(Router.push(Routes, Routes.Profile()).pipe(Command.asNoop)),
    SignOutClicked: ($) => $.set({ open: false }).emit(Events.SignOutRequested()),
  },
  view: (h, { open }) => {
    const { user, signingOut } = h.props;

    return Menu(h, {
      props: {
        open,
        items: [
          { value: "profile", label: "Profile" },
          { value: "signOut", label: "Sign out" },
        ],
        align: "end",
        sideOffset: 8,
        modal: false,
      },
      onEmit: {
        RequestedOpen: () => Message.MenuOpened(),
        RequestedClose: () => Message.MenuClosed(),
        Picked: ({ value }) => value === "signOut" ? Message.SignOutClicked() : undefined,
        Highlighted: () => undefined,
        RequestedQuery: () => undefined,
        Settled: () => undefined,
      },
      view: (menu) =>
        h.div.class("profile").children(
          menu.trigger({
            element: h.button.class("profile__trigger").attrs({
              "aria-label": `${user.name}, profile menu`,
              "aria-busy": ariaBusy(signingOut),
            }),
          }).children(
            Avatar(h, { name: user.name, size: "sm" }),
            h.span.class("profile__name").children(user.name),
            signingOut ? h.span.class("spinner") : Icon(h, "chevronDown"),
          ),
          menu.positioner(h.div.class("menu-positioner")).children(
            menu.popup(h.div.class("menu profile__popup")).children(
              h.div.class("profile__identity").children(
                Avatar(h, { name: user.name, size: "md" }).attr("aria-hidden", "true"),
                h.div.class("profile__details").children(
                  h.div.class("profile__username").children(user.name),
                  h.div.class("profile__email").children(user.email),
                ),
              ),
              menu.separator(h.div.class("profile__separator")),
              menu.linkItem({
                element: h.a
                  .class("menu__item profile__action")
                  .attr("href", Routes.Profile.href())
                  // The menu picks an item on Space, but only Enter follows a link.
                  .on("keydown", ({ key, repeat }) => key === " " && !repeat ? Message.ProfileSpaceKeyPressed() : undefined),
                value: "profile",
                closeOnClick: true,
              }).children(Icon(h, "profile"), "Profile"),
              menu.item({ element: h.div.class("menu__item profile__action"), value: "signOut" }).children(
                Icon(h, "signOut"),
                "Sign out",
              ),
            ),
          ),
        ),
    });
  },
});
