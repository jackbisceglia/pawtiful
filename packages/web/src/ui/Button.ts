import { Array, Boolean, Predicate } from "effect";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { ariaBusy } from "./aria.js";
import { Icon, type IconName } from "./Icon.js";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "xs" | "sm" | "md" | "lg";

export type ButtonLook = {
  readonly variant?: ButtonVariant | undefined;
  readonly size?: ButtonSize | undefined;
  readonly block?: boolean | undefined;
};

export const buttonClass = ({ variant = "secondary", size = "md", block }: ButtonLook = {}) =>
  Array.join(
    Array.filter(
      [
        "btn",
        `btn--${variant}`,
        `btn--${size}`,
        block === true && "btn--block",
      ],
      Predicate.isString,
    ),
    " ",
  );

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
    readonly loading?: boolean | undefined;
    readonly onPress?: M | undefined;
  };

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
    .class(buttonClass(options), options.label === undefined && "btn--icon")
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
  readonly time: string;
  readonly size?: ButtonSize | undefined;
  readonly disabled?: boolean | undefined;
  readonly loading?: boolean | undefined;
  readonly onPress?: M | undefined;
};

/** A slot's Join ⇄ Going button. Its accessible name carries the state and the time: "Going, 6:00 pm". */
export const JoinButton = <M>(h: Html.H<M>, { size = "xs", ...options }: JoinButtonOptions<M>) => {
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
        size,
      }),
    )
    .attrs({
      "aria-label": `${going.label}, ${options.time}`,
      "aria-busy": ariaBusy(loading),
    })
    .children(h.span.children(going.label), h.span.class("spinner"));
};
