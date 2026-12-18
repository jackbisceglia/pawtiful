import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { Icon, type IconName } from "./Icon.js";
import { type Pin, pinClass } from "./pin.js";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "pill"
  | "ghost"
  | "danger"
  | "success";
export type ButtonSize = "sm" | "md" | "lg";

export type ButtonLook = {
  readonly variant?: ButtonVariant | undefined;
  readonly size?: ButtonSize | undefined;
  /** Icon-only: a square footprint. Give the button an `ariaLabel`. */
  readonly iconOnly?: boolean | undefined;
  readonly block?: boolean | undefined;
  readonly pin?: Pin | undefined;
}

/** The button's classes, for something that only looks like one. */
export const buttonClass = (look: ButtonLook = {}) =>
  [
    "btn",
    `btn--${look.variant ?? "pill"}`,
    `btn--${look.size ?? "md"}`,
    look.iconOnly === true && "btn--icon",
    look.block === true && "btn--block",
    pinClass(look.pin),
  ]
    .filter((token) => typeof token === "string")
    .join(" ");

export type ButtonOptions<M> = {
  readonly label?: string | undefined;
  readonly icon?: IconName | undefined;
  /** Required when there's no visible label. */
  readonly ariaLabel?: string | undefined;
  readonly disabled?: boolean | undefined;
  /** Shows the spinner over the label, which keeps its width. Ignores presses. */
  readonly loading?: boolean | undefined;
  /** Leaves the tab order: for pinned specimens that are only to look at. */
  readonly inert?: boolean | undefined;
  readonly onPress?: M | undefined;
} & ButtonLook

/**
 * The Pawtiful button. Variants: primary (one per view), secondary, pill
 * (the default action in a row or card), ghost, danger, success ("Going").
 */
export const Button = <M>(h: Html.H<M>, options: ButtonOptions<M>) => {
  const loading = options.loading === true;
  return KitButton(h, {
    props: { disabled: options.disabled === true },
    onPress: loading ? undefined : options.onPress,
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
      tabindex: options.inert === true ? "-1" : undefined,
    })
    .children(
      options.icon !== undefined && Icon(h, options.icon),
      options.label !== undefined && h.span.children(options.label),
      h.span.class("spinner"),
    );
};

const DrawnCheck = <M>(h: Html.H<M>) =>
  h.svg
    .class("draw")
    .attrs({
      viewBox: "0 0 24 24",
      width: "16",
      height: "16",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2.6",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    })
    .children(h.path.attr("d", "M5 12.5l4.5 4.5L19 7.5"));

export type JoinButtonOptions<M> = {
  readonly going: boolean;
  readonly size?: ButtonSize | undefined;
  readonly pin?: Pin | undefined;
  readonly inert?: boolean | undefined;
  readonly onPress?: M | undefined;
}

/**
 * Join → Going. Both labels share one grid cell, so the width never
 * changes; the swap crossfades with a 3px blur and the check draws in.
 */
export const JoinButton = <M>(h: Html.H<M>, options: JoinButtonOptions<M>) =>
  KitButton(h, { onPress: options.onPress })
    .class(
      buttonClass({
        variant: options.going ? "success" : "pill",
        size: options.size ?? "sm",
        pin: options.pin,
      }),
      options.going && "is-confirming",
    )
    .attrs({
      "aria-pressed": options.going ? "true" : "false",
      tabindex: options.inert === true ? "-1" : undefined,
    })
    .children(
      h.span.class("btn__swap").children(
        h.span.attr("data-active", String(!options.going)).children("Join"),
        h.span
          .attr("data-active", String(options.going))
          .children(DrawnCheck(h), "Going"),
      ),
    );
