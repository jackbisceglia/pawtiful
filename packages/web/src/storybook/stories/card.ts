import { Button } from "../../ui/Button.js";
import { Card, Highlights, RowCard } from "../../ui/Card.js";
import { InputField } from "../../ui/Input.js";
import { Hero, pinOf, Section, Specimen, StateMatrix } from "../docs.js";
import { emptyField, WorstCase } from "../fixtures.js";
import { pinned } from "../pinned.js";
import { type H, Message, type Model } from "../model.js";

const Body = (h: H, title: string, text: string) => [
  h.p.class("h4").children(title),
  h.p.class("small muted").children(text),
];

export const CardStory = (h: H, { typed }: Model) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Card",
    lead: "Use a raised card to group related content, a flat card inside another surface, or a sunken card for an empty state. Dialog cards cast a wider shadow over the page.",
  }),
  Section(
    h,
    { title: "Card variants" },
    Specimen(
      h,
      { tint: true, layout: "grid2" },
      Card(h, {}, ...Body(h, "Raised", ".card: default surface for grouped content.")),
      Card(h, { variant: "flat" }, ...Body(h, "Flat", ".card--flat: just the hairline ring, for cards nested inside other cards.")),
      Card(h, { variant: "sunken" }, ...Body(h, "Sunken", ".card--sunken: wells and empty states.")),
      Card(h, { variant: "sunken" }, ...Body(h, "Empty", "No visits yet. Pick a time on the schedule to add one.")),
      Card(h, {}, ...Body(h, WorstCase.longTitle, WorstCase.longDescription)),
    ),
  ),
  Section(
    h,
    {
      title: "Dialog surface",
      description: "Use the dialog variant for a floating form. Padding adjusts from 28px to 22px on narrow or short screens. The dialog handles focus and dismissal separately.",
    },
    Specimen(
      h,
      { tint: true, layout: "center" },
      h.div.style({ width: "min(100%, 29.5rem)" }).children(
        Card(
          h,
          { variant: "dialog" },
          h.div.style({ display: "grid", gap: "var(--space-4)" }).children(
            h.h2.class("h2").children("Sign in"),
            InputField(h, {
              label: "Email",
              state: emptyField,
              attrs: {
                name: "email",
                type: "email",
                autocomplete: "email",
                placeholder: "Your email address",
              },
              props: { value: typed.email },
              onUpdate: ({ value }) => Message.TypedField({ field: "email", value }),
            }),
            InputField(h, {
              label: "Password",
              state: emptyField,
              attrs: {
                name: "password",
                type: "password",
                autocomplete: "current-password",
                placeholder: "Your password",
              },
              props: { value: typed.password },
              onUpdate: ({ value }) => Message.TypedField({ field: "password", value }),
            }),
            Button(h, {
              type: "button",
              variant: "primary",
              size: "lg",
              block: true,
              label: "Sign in",
            }),
          ),
        ),
      ),
    ),
  ),
  Section(
    h,
    {
      title: "Row card",
      description: "Media, a title with an optional muted line, and a small raised action. The whole card is the button, and the action is decoration (aria-hidden), so there’s never a button inside a button.",
    },
    Specimen(
      h,
      { tint: true },
      StateMatrix(h, ["default", "hover", "focus", "active"], [
        {
          label: "Row card",
          cell: (state) =>
            h.div.style({ width: "300px" }).children(
              pinned(
                RowCard(h, {
                  icon: "tree",
                  title: "About Griggs Park",
                  description: "Fenced · busiest 5–7 PM",
                  action: "Details",
                }),
                pinOf(state),
              ),
            ),
        },
        {
          label: "No description",
          cell: (state) =>
            h.div.style({ width: "300px" }).children(
              pinned(RowCard(h, { icon: "calendar", title: "Your visits", action: "Open" }), pinOf(state)),
            ),
        },
        {
          label: "Long text",
          cell: (state) =>
            h.div.style({ width: "300px" }).children(
              pinned(
                RowCard(h, {
                  icon: "tree",
                  title: WorstCase.longTitle,
                  description: WorstCase.longDescription,
                  action: "Details",
                }),
                pinOf(state),
              ),
            ),
        },
      ]),
    ),
  ),
  Section(
    h,
    {
      title: "Highlights",
      description: "A brand icon, a line and an optional muted detail. Used in the park’s About sheet.",
    },
    Specimen(
      h,
      {},
      h.div.style({ maxWidth: "560px" }).children(
        Highlights(h, [
          { icon: "fence", title: "Fenced, double gate", description: "Griggs Rd entrance" },
          { icon: "clock", title: "Off-leash hours", description: "See posted signs" },
          { icon: "droplet", title: "Water fountain", description: "Off November to April" },
          { icon: "tree", title: "Shade on the west side" },
          { icon: "bench", title: WorstCase.longTitle, description: WorstCase.longDescription },
        ]),
      ),
    ),
  ),
];
