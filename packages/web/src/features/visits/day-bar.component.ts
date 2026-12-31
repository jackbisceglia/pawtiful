import type { Html } from "effect/ui/html";

import { buttonClass } from "../../ui/Button.js";
import { Icon } from "../../ui/Icon.js";

type DayLink<M> = { readonly href: string; readonly message: M };

export type DayBarOptions<M> = {
  readonly label: string;
  readonly date: string;
  readonly previous?: DayLink<M> | undefined;
  readonly next?: DayLink<M> | undefined;
};

const arrow = <M>(h: Html.H<M>, direction: "Previous" | "Next", link?: DayLink<M>) =>
  h.a
    .class(buttonClass({}), "btn--icon")
    .attrs({ href: link?.href, "aria-label": `${direction} day` })
    .on(
      "click",
      (event) => (event.ctrl || event.meta || event.shift || event.alt || event.button !== 0 ? undefined : link?.message),
      { preventDefault: true },
    )
    .children(Icon(h, direction === "Previous" ? "chevronLeft" : "chevronRight"));

export const DayBar = <M>(h: Html.H<M>, options: DayBarOptions<M>) =>
  h.div.class("day-bar").children(
    h.p.class("day-bar__label").attr("role", "status").children(options.label, " ", h.span.class("day-bar__date").children(options.date)),
    arrow(h, "Previous", options.previous),
    arrow(h, "Next", options.next),
  );
