import { AsyncResult } from "effect/reactivity";
import type { Validation } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Button } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { InputField, type InputFieldOptions } from "../../ui/Input.js";

type EmailFieldOptions<M> = Pick<InputFieldOptions<M>, "onUpdate"> & {
  readonly state: Validation.Field<string>;
  readonly readOnly: boolean;
};

export const EmailField = <M>(h: Html.H<M>, { state, readOnly, onUpdate }: EmailFieldOptions<M>) =>
  InputField(h, {
    label: "Email",
    state,
    attrs: {
      name: "email",
      type: "email",
      autocomplete: "email",
      placeholder: "Your email address",
      autocapitalize: "none",
      spellcheck: "false",
    },
    readOnly,
    props: { value: state.value },
    onUpdate,
  });

type SubmitOptions = {
  readonly label: string;
  readonly submission: AsyncResult.AsyncResult<never, Error>;
};

export const SubmitButton = <M>(h: Html.H<M>, { label, submission }: SubmitOptions) =>
  Button(h, { type: "submit", variant: "primary", size: "lg", block: true, label, loading: submission.waiting });

export const SubmitError = <M>(h: Html.H<M>, submission: SubmitOptions["submission"]) =>
  AsyncResult.builder(submission)
    .onError((error) => Feedback(h, error.message))
    .orNull();

type FooterOptions<M> = {
  readonly text: string;
  readonly link: string;
  readonly href: string;
  readonly onFollow: M;
};

/** Offers the other form in the same history entry, so Back still closes the dialog. */
export const AuthFooter = <M>(h: Html.H<M>, { text, link, href, onFollow }: FooterOptions<M>) =>
  h.p.class("p auth__footer").children(
    text,
    " ",
    h.a
      .class("link")
      .attr("href", href)
      .on(
        "click",
        (event) => (event.ctrl || event.meta || event.shift || event.alt || event.button !== 0 ? undefined : onFollow),
        { preventDefault: true },
      )
      .children(link),
  );
