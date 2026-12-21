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
  readonly dot?: "static" | "live" | undefined;
};

export const Badge = <M>(
  h: Html.H<M>,
  { tone = "neutral", icon, dot }: BadgeOptions,
  label: string,
) =>
  h.span
    .class(
      "badge",
      Match.value(tone).pipe(
        Match.when("neutral", () => false as const),
        Match.when(
          Match.is("brand", "solid", "now", "warning", "danger", "info"),
          (tone) => `badge--${tone}`,
        ),
        Match.exhaustive,
      ),
    )
    .children(
      dot !== undefined &&
        h.span.class(
          "badge__dot",
          Match.value(dot).pipe(
            Match.when("live", () => "badge__dot--live"),
            Match.when("static", () => false as const),
            Match.exhaustive,
          ),
        ),
      icon !== undefined && Icon(h, icon),
      label,
    );

export type ChipOptions<M> = {
  readonly pressed: boolean;
  readonly label: string;
  readonly avatar?: View.Content<M> | undefined;
  readonly disabled?: boolean | undefined;
  readonly onPress?: M | undefined;
};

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
      options.avatar !== undefined &&
        h.span.class("chip__avatar").attr("aria-hidden", "true").children(options.avatar),
      h.span.children(options.label),
      options.avatar !== undefined &&
        h.span.class("chip__check").children(Icon(h, "check")),
    );
