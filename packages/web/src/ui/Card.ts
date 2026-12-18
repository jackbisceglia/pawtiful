import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { buttonClass } from "./Button.js";
import { Icon, type IconName } from "./Icon.js";
import { type Pin, pinClass } from "./pin.js";

export type CardVariant = "raised" | "flat" | "sunken";

/** A 12px-radius surface with a hairline and a tight shadow. */
export const Card = <M>(
  h: Html.H<M>,
  options: {
    readonly variant?: CardVariant | undefined;
    /** Deepens its shadow on hover. Prefer RowCard for a whole-card button. */
    readonly interactive?: boolean | undefined;
    readonly pin?: Pin | undefined;
  },
  ...children: readonly (View.Content<M> | string | false | undefined)[]
) =>
  h.div
    .class(
      "card",
      options.variant !== undefined && options.variant !== "raised" && `card--${options.variant}`,
      options.interactive === true && "card--interactive",
      pinClass(options.pin),
    )
    .children(...children);

export type RowCardOptions<M> = {
  readonly icon: IconName;
  readonly title: string;
  readonly description?: string | undefined;
  /** The pill's label. The pill is decoration: the whole card is the button. */
  readonly action: string;
  readonly pin?: Pin | undefined;
  readonly inert?: boolean | undefined;
  readonly onPress?: M | undefined;
}

/**
 * The reference row: media · title and muted line · grey pill. Hovering the
 * card deepens its shadow and the pill's label together.
 */
export const RowCard = <M>(h: Html.H<M>, options: RowCardOptions<M>) =>
  KitButton(h, { onPress: options.onPress })
    .class("card card--interactive promo", pinClass(options.pin))
    .attr("tabindex", options.inert === true ? "-1" : undefined)
    .style({ padding: "var(--space-4)" })
    .children(
      h.span
        .class("promo__media")
        .style({
          background: "var(--color-brand-soft)",
          borderRadius: "var(--radius-md)",
          color: "var(--color-brand-soft-text)",
        })
        .children(Icon(h, options.icon).style({ width: "26px", height: "26px" })),
      h.span.class("promo__body").children(
        h.span.class("promo__title").style({ display: "block" }).children(options.title),
        options.description !== undefined &&
          h.span.class("promo__desc").style({ display: "block" }).children(options.description),
      ),
      h.span
        .class(buttonClass({ variant: "pill", size: "sm" }))
        .attr("aria-hidden", "true")
        .children(options.action),
    );

export type Highlight = {
  readonly icon: IconName;
  readonly title: string;
  readonly description: string;
}

/** Icon · bold title · muted description, as a list (the About sheet). */
export const Highlights = <M>(h: Html.H<M>, items: readonly Highlight[]) =>
  h.ul.class("highlights").children(
    items.map((item) =>
      h.li
        .class("highlight")
        .key(item.title)
        .children(
          h.span.class("highlight__icon").children(Icon(h, item.icon)),
          h.div.children(
            h.p.class("highlight__title").children(item.title),
            h.p.class("highlight__desc").children(item.description),
          ),
        ),
    ),
  );
