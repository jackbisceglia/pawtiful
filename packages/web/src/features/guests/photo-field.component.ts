import type { PhotoUrl } from "@pawtiful/core/lib/schema";
import { Option } from "effect";
import type { Validation } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Field, fieldValidationProps } from "effect/ui/kit";

import { Avatar, EmptyAvatar } from "../../ui/Avatar.js";
import { buttonClass } from "../../ui/Button.js";
import { FieldError } from "../../ui/Input.js";

export const PHOTO_UNREADABLE = "We couldn’t open that photo. Try a JPEG or PNG.";

type PhotoFieldOptions<M> = {
  readonly state: Validation.Field<Option.Option<PhotoUrl>>;
  readonly disabled: boolean;
  readonly onChoose: (files: readonly File[]) => M;
};

export const PhotoField = <M>(h: Html.H<M>, { state, disabled, onChoose }: PhotoFieldOptions<M>) => {
  const PhotoAction = (label: string) => h.span.class(buttonClass({ size: "sm" })).children(label);

  return Field(h, {
    key: "photo",
    props: { ...fieldValidationProps(state), disabled },
    view: (field) =>
      field.root(h.div.class("field guest-form__photo")).children(
        field
          .control(h.input)
          .class("sr-only")
          .attrs({ type: "file", name: "photo", accept: "image/*", "aria-required": "true" })
          .value("")
          .on("change", ({ files }) => onChoose(files)),
        field.label(h.label).children(
          Option.match(state.value, {
            onNone: () => [EmptyAvatar(h, "xl"), PhotoAction("Choose a photo")],
            onSome: (src) => [
              Avatar(h, { size: "xl", name: "Your dog’s photo", src }),
              PhotoAction("Change photo"),
            ],
          }),
        ),
        field.error(FieldError(h, state)),
      ),
  });
};
