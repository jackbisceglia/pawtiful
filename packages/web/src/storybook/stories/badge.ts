import { GuestAvatar } from "../../ui/Avatar.js";
import { Badge, Chip } from "../../ui/Badge.js";
import { Hero, pinOf, Section, Specimen, type State, StateMatrix } from "../docs.js";
import { type GuestId, guests, worstCase } from "../fixtures.js";
import { type H, Message, type Model } from "../model.js";

const guestChip = (h: H, id: GuestId, state: State, pressed: boolean) =>
  Chip(h, {
    pressed,
    label: state === "long" ? worstCase.longGuest.name : guests[id].name,
    avatar: GuestAvatar(h, { ...guests[id], size: "sm" }),
    pin: pinOf(state),
    disabled: state === "disabled",
    inert: true,
  });

export const badgeStory = (h: H, model: Model) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Badge & chip",
    lead: "Badges label things and aren’t interactive. Chips are toggles (aria-pressed). On the park page they pick which of your Guests come along.",
  }),
  Section(
    h,
    { title: "Badges" },
    Specimen(
      h,
      { layout: "stack" },
      h.div.class("row").children(
        Badge(h, {}, "15 dogs"),
        Badge(h, { tone: "brand" }, "You"),
        Badge(h, { tone: "solid" }, "New"),
        Badge(h, { tone: "now", dot: "live" }, "Here now"),
        Badge(h, { tone: "warning", icon: "alert" }, "Fountain off"),
        Badge(h, { tone: "danger" }, "Closed today"),
        Badge(h, { tone: "info", icon: "info" }, "Off-leash 6–9 AM"),
      ),
      h.div.class("row").children(
        Badge(h, {}, "1 dog"),
        Badge(h, { tone: "brand" }, worstCase.longGuest.name),
        Badge(h, { tone: "now", dot: "static" }, "Here now (static dot)"),
      ),
      h.p
        .class("caption")
        .children("The live dot pings once every 1.8s (ease-out) to signal presence. It’s off with reduced motion. Badges never wrap."),
    ),
  ),
  Section(
    h,
    { title: "Chips × states" },
    Specimen(
      h,
      {},
      StateMatrix(h, ["default", "hover", "focus", "active", "disabled", "long"], [
        { label: "Off", cell: (state) => guestChip(h, "pepper", state, false) },
        { label: "On", sub: "aria-pressed", cell: (state) => guestChip(h, "william", state, true) },
        {
          label: "Missing photo",
          cell: (state) =>
            state === "long"
              ? undefined
              : Chip(h, {
                  pressed: false,
                  label: worstCase.hyphenated.name,
                  avatar: GuestAvatar(h, { ...worstCase.hyphenated, size: "sm" }),
                  pin: pinOf(state),
                  disabled: state === "disabled",
                  inert: true,
                }),
        },
        {
          label: "Text chip",
          cell: (state) =>
            Chip(h, {
              pressed: state === "active",
              label: state === "long" ? "Weekday mornings before work" : "Mornings",
              pin: pinOf(state),
              disabled: state === "disabled",
              inert: true,
            }),
        },
      ]),
    ),
  ),
  Section(
    h,
    { title: "Try it" },
    Specimen(
      h,
      {},
      h.p.class("eyebrow").id("bringing-label").style({ margin: "0 0 8px" }).children("Bringing"),
      h.div
        .class("row")
        .attrs({ role: "group", "aria-labelledby": "bringing-label" })
        .children(
          (["william", "pepper"] as const).map((id) =>
            Chip(h, {
              pressed: model.bringing.includes(id),
              label: guests[id].name,
              avatar: GuestAvatar(h, { ...guests[id], size: "sm" }),
              onPress: Message.ToggledBringing({ guest: id }),
            }).key(id),
          ),
        ),
    ),
  ),
];
