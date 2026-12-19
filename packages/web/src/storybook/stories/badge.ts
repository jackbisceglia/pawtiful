import { Array, Match } from "effect";

import { GuestAvatar } from "../../ui/Avatar.js";
import { Badge, Chip } from "../../ui/Badge.js";
import { copyFor, Hero, pinOf, Section, Specimen, type State, StateMatrix } from "../docs.js";
import { type GuestId, guests, worstCase } from "../fixtures.js";
import { pinned } from "../pinned.js";
import { type H, Message, type Model } from "../model.js";

const guestChip = (h: H, id: GuestId, state: State, pressed: boolean) =>
  pinned(
    Chip(h, {
      pressed,
      label: copyFor(state, { usual: guests[id].name, long: worstCase.longGuest.name }),
      avatar: GuestAvatar(h, { ...guests[id], size: "sm" }),
      disabled: state === "disabled",
    }),
    pinOf(state),
  );

export const BadgeStory = (h: H, model: Model) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Badge & chip",
    lead: "Badges label things and aren’t interactive: 4px corners, soft fills. Chips are raised toggles (aria-pressed) with the buttons’ hover and press; on, they turn brand-soft with a cobalt ring. They pick which of your Guests come along.",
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
            Match.value(state).pipe(
              Match.when("long", () => undefined),
              Match.orElse(() =>
                pinned(
                  Chip(h, {
                    pressed: false,
                    label: worstCase.hyphenated.name,
                    avatar: GuestAvatar(h, { ...worstCase.hyphenated, size: "sm" }),
                    disabled: state === "disabled",
                  }),
                  pinOf(state),
                ),
              ),
            ),
        },
        {
          label: "Text chip",
          cell: (state) =>
            pinned(
              Chip(h, {
                pressed: state === "active",
                label: copyFor(state, { usual: "Mornings", long: "Weekday mornings before work" }),
                disabled: state === "disabled",
              }),
              pinOf(state),
            ),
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
          Array.map(["william", "pepper"] as const, (id) =>
            Chip(h, {
              pressed: Array.contains(model.bringing, id),
              label: guests[id].name,
              avatar: GuestAvatar(h, { ...guests[id], size: "sm" }),
              onPress: Message.ToggledBringing({ guest: id }),
            }).key(id),
          ),
        ),
    ),
  ),
];
