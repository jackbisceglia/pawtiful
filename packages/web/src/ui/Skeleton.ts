import { Array } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

/** A bar in place of a line of text. It takes up that line's full height. */
export const SkeletonText = <M>(h: Html.H<M>, width: string) =>
  h.span.class("skeleton skeleton--text").style({ width });

export type SkeletonListOptions<M> = {
  readonly label: string;
  readonly row: () => View.Content<M>;
};

/** The start of a list that is still loading. It is as tall as an `.empty` card, so an empty list doesn't move the page. */
export const SkeletonList = <M>(h: Html.H<M>, { label, row }: SkeletonListOptions<M>) =>
  h.div
    .class("skeleton-list skeleton-in")
    .attr("role", "status")
    .children(
      h.ul.class("list").attr("aria-hidden", "true").children(Array.makeBy(2, () => h.li.children(row()))),
      h.span.class("sr-only").children(label),
    );
