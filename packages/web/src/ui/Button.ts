import { Array, Predicate } from "effect";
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
