import { Array, Boolean, Predicate } from "effect";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { ariaBoolean, ariaBusy } from "./aria.js";
import { Icon, type IconName } from "./Icon.js";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "xs" | "sm" | "md" | "lg";

export type ButtonLook = {
  readonly variant?: ButtonVariant | undefined;
  readonly size?: ButtonSize | undefined;
  /** Icon-only: a square footprint. Give the button an `ariaLabel`. */
  readonly iconOnly?: boolean | undefined;
  readonly block?: boolean | undefined;
};

/** The button's classes, for something that only looks like one. */
export const buttonClass = (look: ButtonLook = {}) =>
  Array.join(
    Array.filter(
      [
        "btn",
        `btn--${look.variant ?? "secondary"}`,
        `btn--${look.size ?? "md"}`,
        look.iconOnly === true && "btn--icon",
        look.block === true && "btn--block",
      ],
      Predicate.isString,
    ),
    " ",
  );

/** A visible label with an optional icon, or an icon alone with an `ariaLabel`. */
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
    /** Shows a spinner over the label and disables the button, which keeps focus. */
    readonly loading?: boolean | undefined;
    readonly onPress?: M | undefined;
  };

/** The Pawtiful button, secondary unless a variant is given. */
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
      "aria-busy": ariaBusy(loading),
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

/** A slot's Join ⇄ Going toggle, named with its time ("Join, 6:00 pm"). */
export const JoinButton = <M>(h: Html.H<M>, options: JoinButtonOptions<M>) => {
  const loading = options.loading === true;
  const going = Boolean.match(options.going, {
    onTrue: () => ({ label: "Going", variant: "primary" }) as const,
    onFalse: () => ({ label: "Join", variant: "secondary" }) as const,
  });

  return KitButton(h, {
    props: { disabled: options.disabled === true || loading, focusableWhenDisabled: loading },
    onPress: options.onPress,
  })
    .class(
      buttonClass({
        variant: going.variant,
        size: options.size ?? "xs",
      }),
    )
    .attrs({
      "aria-label": `${going.label}, ${options.time}`,
      "aria-pressed": ariaBoolean(options.going),
      "aria-busy": ariaBusy(loading),
    })
    .children(h.span.children(going.label), h.span.class("spinner"));
};
