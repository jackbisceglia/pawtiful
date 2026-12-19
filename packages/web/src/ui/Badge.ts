import { Match } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { ariaBoolean } from "./aria.js";
import { Icon, type IconName } from "./Icon.js";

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
};

/** A label. Not interactive. */
export const Badge = <M>(
  h: Html.H<M>,
  options: BadgeOptions,
  label: string,
) =>
  h.span
    .class(
      "badge",
      Match.value(options.tone ?? "neutral").pipe(
        Match.when("neutral", () => false as const),
        Match.orElse((tone) => `badge--${tone}`),
      ),
    )
    .children(
      options.dot !== undefined &&
        h.span.class(
          "badge__dot",
          Match.value(options.dot).pipe(
            Match.when("live", () => "badge__dot--live"),
            Match.when("static", () => false as const),
            Match.exhaustive,
          ),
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
  readonly onPress?: M | undefined;
};

/** A selectable pill (`aria-pressed`), e.g. which Guests come along. */
export const Chip = <M>(h: Html.H<M>, options: ChipOptions<M>) =>
  KitButton(h, {
    props: { disabled: options.disabled === true },
    onPress: options.onPress,
  })
    .class(
      "chip",
      options.avatar === undefined && "chip--text",
    )
    .attr("aria-pressed", ariaBoolean(options.pressed))
    .children(
      options.avatar,
      h.span.children(options.label),
      options.avatar !== undefined &&
        h.span.class("chip__check").children(Icon(h, "check")),
    );
