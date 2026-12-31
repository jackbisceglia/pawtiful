import { Match } from "effect";
import type { Validation } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Field, fieldValidationProps, Input as KitInput } from "effect/ui/kit";

import { Icon } from "./Icon.js";

export type InputAttrs = Html.Attributes & { readonly name: string };

type InputOptions<M> = Parameters<typeof KitInput<M>>[1];

export const Input = <M>(h: Html.H<M>, attrs: InputAttrs, element: NonNullable<InputOptions<M>["element"]> = h.input) =>
  element.key(attrs.name).class("input").attrs(attrs);

export type InputFieldOptions<M> = InputOptions<M> & {
  readonly attrs: InputAttrs;
  readonly label: string;
  readonly hint?: string | undefined;
  readonly state: Validation.Field<unknown>;
  /** Holds the value still but keeps the focus, which `disabled` drops. */
  readonly readOnly?: boolean | undefined;
};

const firstError = Match.type<Validation.Field<unknown>>().pipe(
  Match.tag("Invalid", ({ errors }) => errors[0]),
  Match.orElse(() => undefined),
);

/** What to pass to a field's `error` part. */
export const FieldError = <M>(h: Html.H<M>, state: Validation.Field<unknown>) =>
  h.span.class("small", "field__error").children(Icon(h, "alert"), firstError(state));

export const InputField = <M>(h: Html.H<M>, { label, hint, state, readOnly, attrs, ...input }: InputFieldOptions<M>) =>
  Field(h, {
    key: attrs.name,
    props: { ...fieldValidationProps(state), disabled: input.props.disabled, described: hint !== undefined },
    view: (field) =>
      field.root(h.div.class("field")).children(
        field.label(h.label).children(label),
        KitInput(h, { ...input, element: field.control(Input(h, attrs, input.element)) }).attrs({
          "aria-required": state.required ? "true" : undefined,
          readonly: readOnly === true ? "" : undefined,
        }),
        hint && field.description(h.span.class("small", "muted")).children(hint),
        field.error(FieldError(h, state)),
      ),
  });
