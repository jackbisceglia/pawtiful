import { Array } from "effect";

import type { IconName } from "../ui/Icon.js";

export type Entry = {
  readonly id: string;
  readonly label: string;
  readonly icon: IconName;
  readonly summary: string;
  readonly soon?: boolean;
};

export type Group = {
  readonly group: string;
  readonly entries: readonly Entry[];
};

export const Groups: readonly Group[] = [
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
      { id: "card", label: "Card", icon: "tree", summary: "Dialog surface, raised, flat, sunken, row card, highlights" },
      { id: "button", label: "Button", icon: "plus", summary: "Secondary, primary, ghost, danger, icon, Join ⇄ Going" },
      { id: "badge", label: "Badge & chip", icon: "dot", summary: "Status, live dot, Guest picker" },
      { id: "avatar", label: "Avatar & row", icon: "paw", summary: "Dog tiles, fallbacks, overflow" },
      { id: "input", label: "Input", icon: "leash", summary: "Recessed field, label, hint, error" },
      { id: "select", label: "Native select", icon: "chevronDown", summary: "Picking a park", soon: true },
      { id: "segmented", label: "Segmented & tabs", icon: "busy", summary: "Switching views", soon: true },
      { id: "schedule", label: "Schedule", icon: "calendar", summary: "Header, day bar, slots, paw trail, now, who’s going, About" },
    ],
  },
  {
    group: "Screens",
    entries: [
      { id: "park", label: "Park page", icon: "mapPin", summary: "The prototype, rebuilt from these components" },
    ],
  },
  {
    group: "Overlays",
    entries: [
      { id: "dialog", label: "Modal & sheet", icon: "share", summary: "Centred on desktop, sheet on phones", soon: true },
      { id: "tooltip", label: "Tooltip", icon: "info", summary: "Delay once, instant after", soon: true },
      { id: "toast", label: "Toast", icon: "check", summary: "Confirmations with Undo", soon: true },
    ],
  },
];

export const entries = Array.flatMap(Groups, (group) => group.entries);
export const defaultStory = "overview";
export const entryOf = (id: string) => Array.findFirst(entries, (entry) => entry.id === id);
