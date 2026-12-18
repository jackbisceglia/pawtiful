import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { Icon, type IconName } from "./Icon.js";
import { type Pin, pinClass } from "./pin.js";

export type BadgeTone =
  | "neutral"
  | "brand"
  | "solid"
  | "now"
  | "warning"
  | "danger"
  | "info";

export type BadgeOptions = {
  readonly tone?: BadgeTone | undefined;
  readonly icon?: IconName | undefined;
  /** A leading dot; `live` pings to signal presence (off with reduced motion). */
  readonly dot?: "static" | "live" | undefined;
}

/** A label. Not interactive. */
export const Badge = <M>(
  h: Html.H<M>,
  options: BadgeOptions,
  label: string,
) =>
  h.span
    .class(
      "badge",
      options.tone !== undefined &&
        options.tone !== "neutral" &&
        `badge--${options.tone}`,
    )
    .children(
      options.dot !== undefined &&
        h.span.class(
          "badge__dot",
          options.dot === "live" && "badge__dot--live",
        ),
      options.icon !== undefined && Icon(h, options.icon),
      label,
    );

export type ChipOptions<M> = {
  readonly pressed: boolean;
  readonly label: string;
  /** An avatar before the label (a Guest). Without one it's a text chip. */
  readonly avatar?: View.Content<M> | undefined;
  readonly disabled?: boolean | undefined;
  readonly pin?: Pin | undefined;
  readonly inert?: boolean | undefined;
  readonly onPress?: M | undefined;
}

/** A selectable pill (`aria-pressed`), e.g. which Guests come along. */
export const Chip = <M>(h: Html.H<M>, options: ChipOptions<M>) =>
  KitButton(h, {
    props: { disabled: options.disabled === true },
    onPress: options.onPress,
  })
    .class(
      "chip",
      options.avatar === undefined && "chip--text",
      pinClass(options.pin),
    )
    .attrs({
      "aria-pressed": options.pressed ? "true" : "false",
      tabindex: options.inert === true ? "-1" : undefined,
    })
    .children(
      options.avatar,
      h.span.children(options.label),
      options.avatar !== undefined &&
        h.span.class("chip__check").children(Icon(h, "check")),
    );
