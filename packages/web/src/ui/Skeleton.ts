import { Array } from "effect";
import type { Html } from "effect/ui/html";

/** Plain blocks in place of content that is still loading. */
export const Skeleton = <M>(h: Html.H<M>, label: string, count = 2) =>
  h.div
    .class("list skeleton-list")
    .attr("role", "status")
    .children(
      Array.makeBy(count, () => h.span.class("skeleton")),
      h.span.class("sr-only").children(label),
    );
