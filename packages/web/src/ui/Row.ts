import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

export type RowOptions<M> = {
  readonly href: string;
  readonly tile: View.Content<M>;
  readonly title: string;
  readonly meta: string | View.Content<M>;
  readonly trailing?: string | undefined;
  readonly description?: string | undefined;
};

export const Row = <M>(h: Html.H<M>, { href, tile, title, meta, trailing, description }: RowOptions<M>) =>
  h.a
    .class("card card--interactive row")
    .attr("href", href)
    .children(
      h.span.class("row__tile").attr("aria-hidden", "true").children(tile),
      h.span.class("row__body").children(
        h.span.class("row__title").children(title),
        h.span.class("row__meta").children(meta),
      ),
      trailing !== undefined && h.span.class("row__trailing").children(trailing),
      description !== undefined && h.span.class("sr-only").children(description),
    );
