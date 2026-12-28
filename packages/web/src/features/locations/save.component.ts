import type { Html } from "effect/ui/html";

import { ariaBoolean } from "../../ui/aria.js";
import { Button } from "../../ui/Button.js";

type SaveLocationOptions<M> = {
  readonly title: string;
  readonly saved: boolean;
  readonly waiting: boolean;
  readonly onChange: (saved: boolean) => M;
};

export const SaveLocationButton = <M>(h: Html.H<M>, { title, saved, waiting, onChange }: SaveLocationOptions<M>) =>
  Button(h, {
    icon: "star",
    size: "sm",
    variant: "ghost",
    ariaLabel: `${title} in My Parks`,
    loading: waiting,
    onPress: onChange(!saved),
  }).class("parks__star").attr("aria-pressed", ariaBoolean(saved));
