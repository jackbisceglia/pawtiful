import { Array, Match } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { buttonClass } from "./Button.js";
import { Icon, type IconName } from "./Icon.js";

export type CardVariant = "raised" | "flat" | "sunken";

/** A white surface: 10px radius, a hairline ring and a tight drop. */
export const Card = <M>(
  h: Html.H<M>,
  options: {
    readonly variant?: CardVariant | undefined;
    /** Takes the button overlays on hover and sinks on press. Prefer RowCard for a whole-card button. */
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
  /** The action's label. It's decoration: the whole card is the button. */
  readonly action: string;
  readonly onPress?: M | undefined;
};

/** Media · title and muted line · a small raised action. The whole card is the button. */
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

/** Brand icon · line · muted detail, as a list (the About sheet). */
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
