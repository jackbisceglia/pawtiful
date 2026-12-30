import type { Html } from "effect/ui/html";

/** Stands in for a list of cards that is still loading. It is as tall as one card. */
export const Skeleton = <M>(h: Html.H<M>, label: string) =>
  h.div.class("card skeleton--card").attr("role", "status").children(
    h.span.class("sr-only").children(label),
    h.span.class("skeleton"),
    h.span.class("skeleton"),
  );
