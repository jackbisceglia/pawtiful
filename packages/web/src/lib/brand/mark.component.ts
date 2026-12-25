import type { Html } from "effect/ui/html";

// no-inline keeps a file URL: <use> can't reference a data: URI.
import markSprite from "../../assets/mark.svg?no-inline";

/** The Pawtiful mark in `currentColor`. The buckle and clip use `--mark-hardware`. */
export const Mark = <M>(h: Html.H<M>) =>
  h.svg
    .attrs({ width: "32", height: "32", "aria-hidden": "true" })
    .children(h.use.attr("href", `${markSprite}#mark`));

export const Lockup = <M>(h: Html.H<M>) =>
  h.span.class("lockup").children(
    h.span.class("lockup__mark").children(Mark(h)),
    h.span.class("lockup__word").children("pawtiful"),
  );
