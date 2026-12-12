import { Button, type ButtonSize, type ButtonVariant, JoinButton } from "../../ui/Button.js";
import { RowCard } from "../../ui/Card.js";
import type { IconName } from "../../ui/Icon.js";
import { Hero, Note, pinOf, Section, Specimen, type State, StateMatrix } from "../docs.js";
import { worstCase } from "../fixtures.js";
import { type H, Message, type Model } from "../model.js";

const variants: readonly {
  variant: ButtonVariant;
  label: string;
  text: string;
  icon?: IconName;
}[] = [
  { variant: "primary", label: "Primary", text: "Schedule visit", icon: "plus" },
  { variant: "secondary", label: "Secondary", text: "Directions", icon: "arrow" },
  { variant: "pill", label: "Pill", text: "Details" },
  { variant: "ghost", label: "Ghost", text: "Cancel" },
  { variant: "danger", label: "Danger", text: "Cancel visit" },
  { variant: "success", label: "Success", text: "Going", icon: "check" },
];

const specimen = (
  h: H,
  v: (typeof variants)[number],
  state: State,
  size: ButtonSize = "md",
  iconOnly = false,
) =>
  Button(h, {
    variant: v.variant,
    size,
    label: iconOnly ? undefined : state === "long" ? worstCase.longLabel : v.text,
    icon: iconOnly ? "share" : v.icon,
    ariaLabel: iconOnly ? "Share" : undefined,
    pin: pinOf(state),
    disabled: state === "disabled",
    loading: state === "loading",
    inert: true,
  });

export const buttonStory = (h: H, model: Model) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Button",
    lead: "Every button shares the reference pill’s hover: the shadow deepens and the label darkens. The deeper shadow is pre-rendered on ::after and faded in, so hover costs an opacity change. Press scales to 0.97. Hover only applies on devices with a real pointer.",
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
        variants.map((v) => ({ label: v.label, sub: `.btn--${v.variant}`, cell: (state) => specimen(h, v, state) })),
      ),
    ),
  ),
  Section(
    h,
    {
      title: "Sizes",
      description: "Small (32px), medium (40px), large (48px). On touch screens, small and icon buttons get an invisible 44px hit area.",
    },
    Specimen(
      h,
      {},
      h.table.class("state-grid").children(
        h.thead.children(
          h.tr.children(h.th, h.th.children("Small"), h.th.children("Medium"), h.th.children("Large"), h.th.children("Icon sm / md / lg")),
        ),
        h.tbody.children(
          variants.slice(0, 4).map((v) =>
            h.tr.key(v.variant).children(
              h.td.children(v.label),
              h.td.children(specimen(h, v, "default", "sm")),
              h.td.children(specimen(h, v, "default", "md")),
              h.td.children(specimen(h, v, "default", "lg")),
              h.td.children(
                h.div.class("row").children(
                  specimen(h, v, "default", "sm", true),
                  specimen(h, v, "default", "md", true),
                  specimen(h, v, "default", "lg", true),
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
    { title: "Long text", description: "Labels never wrap; a long label widens the button, so keep them short." },
    Specimen(h, { layout: "row" }, specimen(h, variants[0] ?? { variant: "primary", label: "", text: "" }, "long")),
  ),
  Section(
    h,
    { title: "In a card", description: "The reference card: hovering the card deepens the card’s shadow and the pill’s label together." },
    Specimen(
      h,
      { tint: true, layout: "grid-2" },
      RowCard(h, { icon: "tree", title: "About Griggs Park", description: "Fenced off-leash area · busiest 5–7 PM", action: "Details" }),
      RowCard(h, { icon: "tree", title: "Hover (pinned)", description: "Darker shadow, darker label", action: "Details", pin: "hover", inert: true }),
    ),
  ),
  Section(
    h,
    {
      title: "Join → Going",
      description: "Labels share one grid cell, so the button keeps its width when the label changes. The swap crossfades with a 3px blur and the check draws itself in. Click it.",
    },
    Specimen(
      h,
      { layout: "row" },
      JoinButton(h, { going: model.going, onPress: Message.ToggledJoin() }),
      Button(h, { variant: "primary", label: "Save visit", loading: model.saving, onPress: Message.PressedSave() }),
      h.span.class("caption").children("Loading keeps the label’s width; the spinner sits on top."),
    ),
    Specimen(
      h,
      {},
      StateMatrix(h, ["default", "hover", "focus", "active"], [
        { label: "Join", cell: (state) => JoinButton(h, { going: false, pin: pinOf(state), inert: true }) },
        { label: "Going", cell: (state) => JoinButton(h, { going: true, pin: pinOf(state), inert: true }) },
      ]),
    ),
  ),
  Section(
    h,
    { title: "Usage" },
    h.ul.class("notes").children(
      Note(h, "check", h.b.children("Primary"), ": one per view, for the main commitment (Done, Save)."),
      Note(h, "check", h.b.children("Pill"), ": the default action in a row or card (Join, Details). This is the reference button."),
      Note(h, "check", h.b.children("Secondary"), ": an alternative next to a primary (Directions). ", h.b.children("Ghost"), ": low-emphasis and icon-only controls."),
      Note(h, "check", h.b.children("Danger"), " only for destructive confirmation. Prefer Undo over confirming."),
      Note(h, "info", "Icon-only buttons need an aria-label, and a tooltip once Tooltip is ported."),
    ),
  ),
];
