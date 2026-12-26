import { Array, Boolean } from "effect";

import { JoinButton } from "../../routes/(marketing)/landing/demo/slot.component.js";
import { Button, type ButtonSize, type ButtonVariant } from "../../ui/Button.js";
import { Card, RowCard } from "../../ui/Card.js";
import type { IconName } from "../../ui/Icon.js";
import { copyFor, Hero, Note, pinOf, Section, Specimen, type State, StateMatrix } from "../docs.js";
import { WorstCase } from "../fixtures.js";
import { type H, Message, type Model } from "../model.js";
import { pinned } from "../pinned.js";

type VariantSpec = {
  readonly variant: ButtonVariant;
  readonly label: string;
  readonly text: string;
  readonly icon?: IconName;
};

const primary: VariantSpec = { variant: "primary", label: "Primary", text: "Done" };
const Variants: readonly VariantSpec[] = [
  { variant: "secondary", label: "Secondary", text: "Join" },
  primary,
  { variant: "ghost", label: "Ghost", text: "Cancel" },
  { variant: "danger", label: "Danger", text: "Cancel visit" },
];

const VariantSpecimen = (
  h: H,
  v: VariantSpec,
  state: State,
  size: ButtonSize = "md",
  iconOnly = false,
) =>
  pinned(
    Button(h, {
      variant: v.variant,
      size,
      ...Boolean.match(iconOnly, {
        onTrue: () => ({ icon: "share", ariaLabel: "Share" }) as const,
        onFalse: () => ({ label: copyFor(state, { usual: v.text, long: WorstCase.longLabel }), icon: v.icon }),
      }),
      disabled: state === "disabled",
      loading: state === "loading",
    }),
    pinOf(state),
  );

export const ButtonStory = (h: H, model: Model) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Button",
    lead: "Secondary buttons use a 1px inset edge and a small shadow to stay visible on cards. Primary buttons use a brand fill lit from above. Pressing either moves the shadow inside.",
  }),
  Section(
    h,
    { title: "Variants × states", description: "Medium size. Hover, focus-visible and active are pinned with classes." },
    Specimen(
      h,
      {},
      StateMatrix(
        h,
        ["default", "hover", "focus", "active", "disabled", "loading"],
        Array.map(Variants, (v) => ({ label: v.label, sub: `.btn--${v.variant}`, cell: (state) => VariantSpecimen(h, v, state) })),
      ),
    ),
  ),
  Section(
    h,
    {
      title: "Sizes",
      description: "Extra small (22px, Join in a slot), small (30px, the day arrows), medium (36px), large (44px, Done). On touch screens, xs, small and icon buttons get an invisible 44px hit area.",
    },
    Specimen(
      h,
      {},
      h.table.class("state-grid").attr("inert", "").children(
        h.thead.children(
          h.tr.children(h.th, h.th.children("XS"), h.th.children("Small"), h.th.children("Medium"), h.th.children("Large"), h.th.children("Icon sm / md / lg")),
        ),
        h.tbody.children(
          Array.map(Variants, (v) =>
            h.tr.key(v.variant).children(
              h.td.children(v.label),
              h.td.children(VariantSpecimen(h, v, "default", "xs")),
              h.td.children(VariantSpecimen(h, v, "default", "sm")),
              h.td.children(VariantSpecimen(h, v, "default", "md")),
              h.td.children(VariantSpecimen(h, v, "default", "lg")),
              h.td.children(
                h.div.class("row").children(
                  VariantSpecimen(h, v, "default", "sm", true),
                  VariantSpecimen(h, v, "default", "md", true),
                  VariantSpecimen(h, v, "default", "lg", true),
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  ),
  Section(
    h,
    { title: "On a card", description: "Large, full-width actions on the surface colour." },
    Specimen(h, { tint: true, layout: "grid2" },
      Card(h, {}, Button(h, { variant: "primary", size: "lg", block: true, label: "Sign in" })),
      Card(h, {}, Button(h, { variant: "secondary", size: "lg", block: true, label: "Email me a code instead" })),
    ),
  ),
  Section(
    h,
    { title: "Long text", description: "Labels never wrap; a long label widens the button, so keep them short." },
    Specimen(h, { layout: "row" }, VariantSpecimen(h, primary, "long")),
  ),
  Section(
    h,
    { title: "In a card", description: "A whole-card button: the card takes the same hover overlay and sinks on press. The small action inside is decoration." },
    Specimen(
      h,
      { tint: true, layout: "grid2" },
      RowCard(h, { icon: "tree", title: "About Griggs Park", description: "Fenced off-leash area · busiest 5–7 PM", action: "Details" }),
      h.div
        .attr("inert", "")
        .children(pinned(RowCard(h, { icon: "tree", title: "Hover (pinned)", description: "A 4% ink overlay", action: "Details" }), "hover")),
    ),
  ),
  Section(
    h,
    {
      title: "Join ⇄ Going",
      description: "A slot’s one action, 22px tall. Join is the raised neutral button with ink text; Going is the lit brand one. The label carries the state, so there’s no aria-pressed. Click it.",
    },
    Specimen(
      h,
      { layout: "row" },
      JoinButton(h, { going: model.going, time: "6:00 pm", onPress: Message.ToggledJoin() }),
      Button(h, { variant: "primary", label: "Save visit", loading: model.saving, onPress: Message.PressedSave() }),
      h.span.class("caption").children("Loading keeps the label’s width; the spinner sits on top."),
    ),
    Specimen(
      h,
      {},
      StateMatrix(h, ["default", "hover", "focus", "active"], [
        { label: "Join", cell: (state) => pinned(JoinButton(h, { going: false, time: "6:00 pm" }), pinOf(state)) },
        { label: "Going", cell: (state) => pinned(JoinButton(h, { going: true, time: "6:00 pm" }), pinOf(state)) },
      ]),
    ),
  ),
  Section(
    h,
    { title: "Usage" },
    h.ul.class("notes").children(
      Note(h, "check", h.b.children("Secondary"), ": the default, for actions in a row or bar (Join, the day arrows). Ink text, never brand-coloured."),
      Note(h, "check", h.b.children("Primary"), ": the one commitment in a view (Done), or a confirmed state (Going, the Now pill)."),
      Note(h, "check", h.b.children("Ghost"), ": low-emphasis and icon-only controls in a header (the info button)."),
      Note(h, "check", h.b.children("Danger"), " only for destructive confirmation. Prefer Undo over confirming."),
      Note(h, "info", "Icon-only buttons need an aria-label, and a tooltip once Tooltip is ported."),
    ),
  ),
];
