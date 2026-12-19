import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { Icon, type IconName } from "./Icon.js";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "xs" | "sm" | "md" | "lg";

export type ButtonLook = {
  readonly variant?: ButtonVariant | undefined;
  readonly size?: ButtonSize | undefined;
  /** Icon-only: a square footprint. Give the button an `ariaLabel`. */
  readonly iconOnly?: boolean | undefined;
  readonly block?: boolean | undefined;
}

/** The button's classes, for something that only looks like one. */
export const buttonClass = (look: ButtonLook = {}) =>
  [
    "btn",
    `btn--${look.variant ?? "secondary"}`,
    `btn--${look.size ?? "md"}`,
    look.iconOnly === true && "btn--icon",
    look.block === true && "btn--block",
  ]
    .filter((token) => typeof token === "string")
    .join(" ");

/**
 * What the button says: a visible label (an icon beside it is optional), or
 * an icon alone, which then needs an `ariaLabel`. An unnamed button doesn't
 * type-check.
 */
export type ButtonContent =
  | {
      readonly label: string;
      readonly icon?: IconName | undefined;
      readonly ariaLabel?: string | undefined;
    }
  | {
      readonly label?: undefined;
      readonly icon: IconName;
      readonly ariaLabel: string;
    };

export type ButtonOptions<M> = ButtonContent &
  ButtonLook & {
    readonly type?: "button" | "submit" | "reset" | undefined;
    readonly disabled?: boolean | undefined;
    /**
     * Saving: the spinner covers the label, which keeps its width. The button
     * is disabled but stays focusable (`aria-disabled`), so focus isn't lost.
     */
    readonly loading?: boolean | undefined;
    readonly onPress?: M | undefined;
  };

/**
 * The Pawtiful button. Variants: secondary (the default: a white raised
 * control), primary (filled and lit: the one action, or a confirmed state),
 * ghost (no surface until touched), danger (primary in red).
 */
export const Button = <M>(h: Html.H<M>, options: ButtonOptions<M>) => {
  const loading = options.loading === true;
  return KitButton(h, {
    props: {
      type: options.type,
      disabled: options.disabled === true || loading,
      focusableWhenDisabled: loading,
    },
    onPress: options.onPress,
  })
    .class(
      buttonClass({
        ...options,
        iconOnly: options.iconOnly ?? options.label === undefined,
      }),
    )
    .attrs({
      "aria-label": options.ariaLabel,
      "aria-busy": loading ? "true" : undefined,
    })
    .children(
      options.icon !== undefined && Icon(h, options.icon),
      options.label !== undefined && h.span.children(options.label),
      h.span.class("spinner"),
    );
};

export type JoinButtonOptions<M> = {
  readonly going: boolean;
  /** The Event's time, e.g. "6:00 pm": only in the accessible name. */
  readonly time: string;
  readonly size?: ButtonSize | undefined;
  readonly disabled?: boolean | undefined;
  /** Joining or leaving is in flight: same treatment as Button's `loading`. */
  readonly loading?: boolean | undefined;
  readonly onPress?: M | undefined;
};

/**
 * Join ⇄ Going, a slot's one action. Join is the raised neutral button;
 * Going is the lit brand one. `aria-pressed` carries the state; the
 * accessible name adds the time ("Join, 6:00 pm") so a list of them isn't a
 * row of identical stops.
 */
export const JoinButton = <M>(h: Html.H<M>, options: JoinButtonOptions<M>) => {
  const loading = options.loading === true;
  const label = options.going ? "Going" : "Join";
  return KitButton(h, {
    props: { disabled: options.disabled === true || loading, focusableWhenDisabled: loading },
    onPress: options.onPress,
  })
    .class(
      buttonClass({
        variant: options.going ? "primary" : "secondary",
        size: options.size ?? "xs",
      }),
    )
    .attrs({
      "aria-label": `${label}, ${options.time}`,
      "aria-pressed": options.going ? "true" : "false",
      "aria-busy": loading ? "true" : undefined,
    })
    .children(h.span.children(label), h.span.class("spinner"));
};
