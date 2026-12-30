import type { Html } from "effect/ui/html";

/** Stands in for a list of cards that is still loading. It is as tall as one card. */
export const Skeleton = <M>(h: Html.H<M>, label: string) =>
  h.div.class("skeleton skeleton--card").attr("role", "status").children(h.span.class("sr-only").children(label));
