import { InputField } from "../../ui/Input.js";
import { emptyField, invalidField } from "../fixtures.js";
import { Hero, pinOf, Section, Specimen, type State, StateMatrix } from "../docs.js";
import { type H, Message, type Model } from "../model.js";
import { pinned } from "../pinned.js";

const nameField = { label: "Dog’s name", hint: "Shown on the schedule." };

const PinnedField = (h: H, state: State) =>
  InputField(h, {
    ...nameField,
    state: state === "error" ? invalidField("Enter a name.") : emptyField,
    element: pinned(h.input, pinOf(state)),
    attrs: { name: `input-${state}`, placeholder: "e.g. Pepper" },
    props: { value: state === "focus" ? "Pepp" : "", disabled: state === "disabled" },
  });

export const InputStory = (h: H, { typed }: Model) => [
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
      InputField(h, {
        ...nameField,
        state: emptyField,
        attrs: { name: "name", placeholder: "e.g. Pepper" },
        props: { value: typed.name },
        onUpdate: ({ value }) => Message.TypedField({ field: "name", value }),
      }),
      InputField(h, {
        label: "Breed · optional",
        state: emptyField,
        attrs: { name: "breed", placeholder: "e.g. Border collie mix" },
        props: { value: typed.breed },
        onUpdate: ({ value }) => Message.TypedField({ field: "breed", value }),
      }),
    ),
  ),
  Section(
    h,
    {
      title: "States",
      description: "An error appears below the hint and adds a second rim. The input references both with aria-describedby.",
    },
    Specimen(
      h,
      {},
      StateMatrix(h, ["default", "hover", "focus", "disabled", "error"], [
        { label: "Text input", cell: (state) => h.div.style({ width: "9.5rem" }).children(PinnedField(h, state)) },
      ]),
    ),
  ),
];
