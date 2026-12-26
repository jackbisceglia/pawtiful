import type { Html } from "effect/ui/html";

import { Icon } from "./Icon.js";

export type InputAttrs = Readonly<Record<string, string>> & { readonly name: string };

export const Input = <M>(h: Html.H<M>, attrs: InputAttrs) =>
  h.input.key(attrs.name).class("input").attrs(attrs);

export const InputField = <M>(
  h: Html.H<M>,
  options: {
    readonly id: string;
    readonly label: string;
    readonly hint?: string | undefined;
    readonly error?: string | undefined;
  },
  input: ReturnType<typeof Input<M>>,
) => {
  const { id, label, hint, error } = options;
  const message = error ?? hint;
  const description = `${id}-description`;

  return h.div.class("field").children(
    h.label.attr("for", id).children(label),
    input.attrs({ id, "aria-describedby": message ? description : undefined, "aria-invalid": error ? "true" : undefined }),
    message &&
      h.span
        .class("small", error ? "field__error" : "muted")
        .id(description)
        .children(error && Icon(h, "alert"), message),
  );
};
