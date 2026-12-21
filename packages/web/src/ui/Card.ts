import { Array, Match } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { buttonClass } from "./Button.js";
import { Icon, type IconName } from "./Icon.js";

export type CardVariant = "raised" | "flat" | "sunken";

export const Card = <M>(
  h: Html.H<M>,
  options: {
    readonly variant?: CardVariant | undefined;
    readonly interactive?: boolean | undefined;
  },
  ...children: readonly (View.Content<M> | string | false | undefined)[]
) =>
  h.div
    .class(
      "card",
      Match.value(options.variant ?? "raised").pipe(
        Match.when("raised", () => false as const),
        Match.when(Match.is("flat", "sunken"), (variant) => `card--${variant}`),
        Match.exhaustive,
      ),
      options.interactive === true && "card--interactive",
    )
    .children(...children);

export type RowCardOptions<M> = {
  readonly icon: IconName;
  readonly title: string;
  readonly description?: string | undefined;
  readonly action: string;
  readonly onPress?: M | undefined;
};

export const RowCard = <M>(h: Html.H<M>, options: RowCardOptions<M>) =>
  KitButton(h, { onPress: options.onPress })
    .class("card card--interactive promo")
    .children(
      h.span.class("promo__media").children(Icon(h, options.icon)),
      h.span.class("promo__body").children(
        h.span.class("promo__title").children(options.title),
        options.description !== undefined && h.span.class("promo__desc").children(options.description),
      ),
      h.span
        .class(buttonClass({ variant: "secondary", size: "xs" }))
        .attr("aria-hidden", "true")
        .children(options.action),
    );

export type Highlight = {
  readonly icon: IconName;
  readonly title: string;
  readonly description?: string | undefined;
};

export const Highlights = <M>(h: Html.H<M>, items: readonly Highlight[]) =>
  h.ul.class("highlights").children(
    Array.map(items, (item) =>
      h.li
        .class("highlight")
        .key(item.title)
        .children(
          h.span.class("highlight__icon").children(Icon(h, item.icon)),
          h.div.children(
            h.p.class("highlight__title").children(item.title),
            item.description !== undefined && h.small.class("highlight__desc").children(item.description),
          ),
        ),
    ),
  );
