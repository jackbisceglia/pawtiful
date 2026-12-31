import type { Html } from "effect/ui/html";

import { ariaBoolean } from "../../ui/aria.js";
import { Button } from "../../ui/Button.js";

type SaveLocationOptions<M> = {
  readonly title: string;
  readonly disabled: boolean;
  readonly saved: boolean;
  readonly onChange: (saved: boolean) => M;
};

export const SaveLocationButton = <M>(h: Html.H<M>, { title, saved, disabled, onChange }: SaveLocationOptions<M>) =>
  Button(h, {
    icon: "star",
    disabled,
    size: "md",
    variant: "ghost",
    ariaLabel: `${title} in My Parks`,
    onPress: onChange(!saved),
  }).class("parks__control parks__star").attr("aria-pressed", ariaBoolean(saved));
