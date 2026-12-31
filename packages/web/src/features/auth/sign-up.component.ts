import { constraints as passwordConstraints } from "@pawtiful/core/modules/auth/contract/password";
import { Effect, Match, Option, Redacted, Schema, String } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Router, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { FormFocusInvalid } from "effect/ui/kit";

import { SignUpError } from "../../lib/auth/errors.js";
import { Password, SignUpCredentials, User } from "../../lib/auth/schema.js";
import { Auth } from "../../lib/auth/service.js";
import { Session, ViewerData } from "../../lib/auth/session.query.js";
import { RegistrationEmailRules } from "../../lib/rules/email.js";
import { NameRules } from "../../lib/rules/name.js";
import { NewPasswordRules } from "../../lib/rules/password.js";
import { Routes } from "../../routes/index.js";
import { InputField } from "../../ui/Input.js";
import { AuthFooter, EmailField, SubmitButton, SubmitError } from "./form.component.js";

const Fields = Validation.make({
  name: NameRules,
  email: RegistrationEmailRules,
  password: NewPasswordRules,
});

const Message = UiSchema.TaggedEnum({
  NameChanged: { value: Schema.String },
  EmailChanged: { value: Schema.String },
  PasswordChanged: { value: Password },
  FormSubmitted: {},
  SignUpFailed: { error: SignUpError },
  SignInClicked: {},
});

class SignUp extends Command.Service<SignUp>()("auth/SignUp", {
  args: SignUpCredentials,
  success: User,
  error: SignUpError,
  invalidates: () => [Session, ViewerData],
  writes: (user) => [Session.set({}, Option.some(user))],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const auth = yield* Auth;

      return auth.signUp;
    }),
  );
}

const signUp = ({ name, email, password }: SignUpCredentials) =>
  SignUp.make({ name: String.trim(name), email, password }).pipe(
    Command.match({
      onSuccess: () => Component.noop,
      onFailure: (error) => Message.SignUpFailed({ error }),
    }),
  );

const Form = Html.ref("SignUpForm", "form");

export const SignUpForm = Html.component({
  name: "SignUpForm",
  model: Schema.Struct({
    fields: Fields.State,
    submission: AsyncResult.Schema({ error: SignUpError }),
  }),
  message: Message,
  restore: false,
}).make({
  init: () => ({
    fields: Fields.init({ name: "", email: "", password: Redacted.make("") }),
    submission: AsyncResult.initial(),
  }),
  update: {
    NameChanged: ($, { value }) => $.evolve({ fields: Fields.change("name", value), submission: () => AsyncResult.initial() }),
    EmailChanged: ($, { value }) => $.evolve({ fields: Fields.change("email", value), submission: () => AsyncResult.initial() }),
    PasswordChanged: ($, { value }) => $.evolve({ fields: Fields.change("password", value), submission: () => AsyncResult.initial() }),
    FormSubmitted: ($) => {
      if ($.model.submission.waiting) return $.model;

      const fields = Fields.submit($.model.fields);

      return Option.match(Fields.validate(fields).value, {
        onNone: () => $.evolve({ fields: () => fields }).run(FormFocusInvalid.make({ ref: Form })),
        onSome: (credentials) => $.set({ fields, submission: AsyncResult.initial(true) }).run(signUp(credentials)),
      });
    },
    SignUpFailed: ($, { error }) =>
      Match.value(error).pipe(
        Match.tag("EmailTaken", ({ message }) =>
          $.set({
            fields: Fields.reject($.model.fields, { email: [message] }),
            submission: AsyncResult.initial(),
          }).run(FormFocusInvalid.make({ ref: Form })),
        ),
        Match.orElse((failure) => $.evolve({ submission: () => AsyncResult.fail(failure) })),
      ),
    SignInClicked: ($) =>
      $.model.submission.waiting
        ? $.model
        : $.run(Router.replace(Routes, Routes.SignIn()).pipe(Command.asNoop)),
  },
  view: (h, { fields, submission }) => {
    const { name, email, password } = Fields.validate(fields).fields;

    return h.div.class("auth__form").children(
      h.form
        .class("auth__fields")
        .attrs({ method: "post", novalidate: "" })
        .ref(Form)
        .on("submit", Message.FormSubmitted())
        .children(
          InputField(h, {
            label: "Username",
            hint: "Other people at the park will see this.",
            state: name,
            attrs: {
              name: "name",
              type: "text",
              autocomplete: "nickname",
              placeholder: "Your name at the park",
            },
            readOnly: submission.waiting,
            props: { value: name.value },
            onUpdate: Message.NameChanged,
          }),
          EmailField(h, { state: email, readOnly: submission.waiting, onUpdate: Message.EmailChanged }),
          InputField(h, {
            label: "Password",
            hint: `Use at least ${passwordConstraints.length.min.toString()} characters.`,
            state: password,
            attrs: {
              name: "password",
              type: "password",
              autocomplete: "new-password",
              placeholder: `At least ${passwordConstraints.length.min.toString()} characters`,
            },
            readOnly: submission.waiting,
            props: { value: Redacted.value(password.value) },
            onUpdate: ({ value }) => Message.PasswordChanged({ value: Redacted.make(value) }),
          }),
          SubmitButton(h, { label: "Create account", submission }),
          SubmitError(h, submission),
        ),
      AuthFooter(h, {
        text: "Already have an account?",
        link: "Sign in",
        href: Routes.SignIn.href(),
        onFollow: Message.SignInClicked(),
      }),
    );
  },
}).pipe(Component.provide(SignUp.layer));
