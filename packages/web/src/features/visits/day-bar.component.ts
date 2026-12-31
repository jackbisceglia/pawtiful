import type { Html } from "effect/ui/html";

import { Button } from "../../ui/Button.js";

export type DayBarOptions<M> = {
  readonly label: string;
  readonly date: string;
  readonly onPrevious?: M | undefined;
  readonly onNext?: M | undefined;
};

export const PendingDayBar = <M>(h: Html.H<M>) =>
  h.div.class("day-bar").children(h.span.class("skeleton").style({ width: "8rem", height: "var(--control-md)" }));

export const DayBar = <M>(h: Html.H<M>, options: DayBarOptions<M>) =>
  h.div.class("day-bar").children(
    h.p.class("day-bar__label").attr("role", "status").children(options.label, " ", h.span.class("day-bar__date").children(options.date)),
    Button(h, { size: "md", icon: "chevronLeft", ariaLabel: "Previous day", onPress: options.onPrevious }),
    Button(h, { size: "md", icon: "chevronRight", ariaLabel: "Next day", onPress: options.onNext }),
  );
