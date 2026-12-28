import type { Html } from "effect/ui/html";

import { Button } from "../../ui/Button.js";
import { Paw } from "../../ui/Paw.js";

export type DayEndOptions<M> = {
  /** The next day as it reads in a sentence: “tomorrow” or “Sunday”. */
  readonly next: string;
  readonly onNext: M;
};

export const DayEnd = <M>(h: Html.H<M>, { next, onNext }: DayEndOptions<M>) =>
  h.div.class("day-end").children(
    Paw(h),
    Button(h, { variant: "ghost", icon: "chevronRight", label: `On to ${next}`, onPress: onNext }),
  );
