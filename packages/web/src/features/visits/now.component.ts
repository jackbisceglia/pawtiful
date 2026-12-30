import { Boolean, Schema } from "effect";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { Icon, type IconName } from "../../ui/Icon.js";
import { type MinuteOfDay, timeLabel } from "../../ui/Slot.js";

export const NowLine = <M>(h: Html.H<M>, minutes: MinuteOfDay) =>
  h.div.class("now-line").attrs({ role: "separator", "aria-label": `Now, ${timeLabel(minutes)}` });

export type NowSide = typeof NowSide.Type;
export const NowSide = Schema.Literals(["above", "visible", "below"]);

const Directions = {
  up: "arrowUp",
  down: "arrowDown",
  left: "chevronLeft",
  right: "chevronRight",
} as const satisfies Record<string, IconName>;

export type NowPillOptions<M> = {
  readonly direction: keyof typeof Directions;
  readonly shown: boolean;
  readonly label?: string | undefined;
  readonly onPress?: M | undefined;
};

export const NowPill = <M>(h: Html.H<M>, { direction, shown, label = "Now", onPress }: NowPillOptions<M>) =>
  KitButton(h, { onPress })
    .class("btn btn--primary now-pill", shown && "now-pill--shown")
    .attrs(
      Boolean.match(shown, {
        onTrue: () => ({}),
        onFalse: () => ({ "aria-hidden": "true", tabindex: "-1" }) as const,
      }),
    )
    .children(Icon(h, Directions[direction]), label);
