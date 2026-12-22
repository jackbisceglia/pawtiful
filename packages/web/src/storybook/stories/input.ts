import { Input, InputField } from "../../ui/Input.js";
import { Hero, pinOf, Section, Specimen, type State, StateMatrix } from "../docs.js";
import type { H } from "../model.js";
import { pinned } from "../pinned.js";

const NameField = (h: H, state?: State) => {
  const id = `input-${state ?? "live"}`;
  const input = Input(h, {
    name: id,
    placeholder: "e.g. Pepper",
    ...(state === "disabled" ? { disabled: "" } : {}),
    ...(state === "focus" ? { value: "Pepp" } : {}),
  });

  return InputField(
    h,
    {
      id,
      label: "Dog’s name",
      hint: "Shown on the schedule.",
      error: state === "error" ? "Enter a name." : undefined,
    },
    state ? pinned(input, pinOf(state)) : input,
  );
};

export const InputStory = (h: H) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Input",
    lead: "A fine border and a short shadow define the field edge. The field is 44px tall with 16px text.",
  }),
  Section(
    h,
    { title: "Try it", description: "Tab through the fields to see the focus ring." },
    Specimen(
      h,
      { layout: "grid2" },
      NameField(h),
      InputField(h, { id: "input-breed", label: "Breed · optional" }, Input(h, {
        name: "breed",
        placeholder: "e.g. Border collie mix",
      })),
    ),
  ),
  Section(
    h,
    {
      title: "States",
      description: "An error replaces the hint and adds a second rim. The input references the message with aria-describedby.",
    },
    Specimen(
      h,
      {},
      StateMatrix(h, ["default", "hover", "focus", "disabled", "error"], [
        { label: "Text input", cell: (state) => h.div.style({ width: "9.5rem" }).children(NameField(h, state)) },
      ]),
    ),
  ),
];
