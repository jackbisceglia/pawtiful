import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { Icon } from "../../ui/Icon.js";

export type DayEndOptions<M> = {
  readonly label: string;
  readonly date: string;
  readonly onNext: M;
};

/** The row after a day’s last slot, which opens the next day. */
export const DayEnd = <M>(h: Html.H<M>, { label, date, onNext }: DayEndOptions<M>) =>
  KitButton(h, { onPress: onNext })
    .class("day-end")
    .children(
      h.span.class("day-end__day").children(label),
      " ",
      h.span.class("day-end__date").children(date),
      Icon(h, "chevronRight"),
    );
