import { PhotoUrl } from "@pawtiful/core/lib/schema";
import { GuestNameFromString } from "@pawtiful/core/modules/guests/contract/schema";
import { Option, Schema, String } from "effect";
import { Validation } from "effect/ui";

export const GuestNameRules = {
  required: "Enter your dog’s name.",
  isEmpty: (name: string) => String.isEmpty(String.trim(name)),
  rules: [Validation.Rule.fromSchema(GuestNameFromString, () => "Use 80 characters or fewer.")],
};

export const GuestPhotoRules = {
  value: Schema.Option(PhotoUrl),
  required: "Choose a photo of your dog.",
  isEmpty: Option.isNone,
};
