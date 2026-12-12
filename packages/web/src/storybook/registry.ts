import type { IconName } from "../ui/Icon.js";

export type Entry = {
  readonly id: string;
  readonly label: string;
  readonly icon: IconName;
  readonly summary: string;
  /** Not ported from tools/design-system yet. */
  readonly soon?: boolean;
}

export const groups: readonly { readonly group: string; readonly entries: readonly Entry[] }[] = [
  {
    group: "Start",
    entries: [
      { id: "overview", label: "Overview", icon: "sparkle", summary: "What this is, locked decisions" },
      { id: "tokens", label: "Tokens", icon: "droplet", summary: "Colour, type, space, radius, elevation, motion" },
      { id: "typography", label: "Typography", icon: "info", summary: "Headings, body, muted, caption, link" },
    ],
  },
  {
    group: "Components",
    entries: [
      { id: "button", label: "Button", icon: "plus", summary: "Primary, secondary, pill, ghost, icon, Join → Going" },
      { id: "badge", label: "Badge & chip", icon: "dot", summary: "Status, live dot, Guest picker" },
      { id: "avatar", label: "Avatar & stack", icon: "paw", summary: "Guests, fallbacks, overflow" },
      { id: "card", label: "Card & highlights", icon: "tree", summary: "Cards, row card, highlight rows" },
      { id: "input", label: "Input", icon: "leash", summary: "Label, hint, error", soon: true },
      { id: "select", label: "Native select", icon: "chevron-down", summary: "Picking a park", soon: true },
      { id: "segmented", label: "Segmented & tabs", icon: "busy", summary: "Switching views", soon: true },
      { id: "schedule", label: "Day picker & slot", icon: "calendar", summary: "The scheduling primitives", soon: true },
    ],
  },
  {
    group: "Overlays",
    entries: [
      { id: "dialog", label: "Modal & sheet", icon: "share", summary: "Centred on desktop, sheet on phones", soon: true },
      { id: "popover", label: "Popover", icon: "chevron-down", summary: "Who’s going", soon: true },
      { id: "tooltip", label: "Tooltip", icon: "info", summary: "Delay once, instant after", soon: true },
      { id: "toast", label: "Toast", icon: "check", summary: "Confirmations with Undo", soon: true },
    ],
  },
];

export const entries = groups.flatMap((group) => group.entries);
export const defaultStory = "overview";
export const entryOf = (id: string) => entries.find((entry) => entry.id === id);
