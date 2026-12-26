import { Array } from "effect";
import type { Html } from "effect/ui/html";

const Paw = <M>(h: Html.H<M>) => h.span.class("session-loading__paw").attr("aria-hidden", "true");

export const Loading = <M>(h: Html.H<M>, label: string) =>
  h.div
    .class("session-loading")
    .attr("role", "status")
    .children(
      Array.makeBy(4, () => Paw(h)),
      h.span.class("sr-only").children(label),
    );
