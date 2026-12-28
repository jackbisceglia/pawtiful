import { Array } from "effect";
import type { Html } from "effect/ui/html";

import { Paw } from "./Paw.js";

export const Loading = <M>(h: Html.H<M>, label: string) =>
  h.div
    .class("session-loading")
    .attr("role", "status")
    .children(
      Array.makeBy(4, () => Paw(h).class("session-loading__paw")),
      h.span.class("sr-only").children(label),
    );
