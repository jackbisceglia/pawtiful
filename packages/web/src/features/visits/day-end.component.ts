import type { Html } from "effect/ui/html";

import { Button } from "../../ui/Button.js";
import { PawTrail } from "../../ui/Slot.js";

export type DayEndOptions<M> = {
  /** The next day as it reads in a sentence: “tomorrow” or “Sunday”. */
  readonly next: string;
  readonly onNext: M;
};

export const DayEnd = <M>(h: Html.H<M>, { next, onNext }: DayEndOptions<M>) =>
  h.div.class("empty day-end").children(
    PawTrail(h),
    h.p.class("p muted").children("That’s the whole day."),
    Button(h, { variant: "ghost", icon: "chevronRight", label: `On to ${next}`, onPress: onNext }),
  );
