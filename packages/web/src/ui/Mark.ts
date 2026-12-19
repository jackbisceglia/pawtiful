import type { Html } from "effect/ui/html";

// no-inline keeps a file URL: <use> can't reference a data: URI.
import markSprite from "../assets/mark.svg?no-inline";

/** The leash-"p" mark in currentColor, with its buckle and clip in `--mark-hardware`. */
export const Mark = <M>(h: Html.H<M>) =>
  h.svg
    .attrs({ width: "32", height: "32", "aria-hidden": "true" })
    .children(h.use.attr("href", `${markSprite}#mark`));

/** The mark beside the "pawtiful" wordmark. */
export const Lockup = <M>(h: Html.H<M>) =>
  h.span.class("lockup").children(
    h.span.class("lockup__mark").children(Mark(h)),
    h.span.class("lockup__word").children("pawtiful"),
  );
