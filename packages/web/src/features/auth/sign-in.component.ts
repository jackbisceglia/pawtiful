import { Effect, Option, Redacted, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Router, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { FormFocusInvalid } from "effect/ui/kit";

import { SignInError } from "../../lib/auth/errors.js";
import { Password, SignInCredentials, User } from "../../lib/auth/schema.js";
import { Auth } from "../../lib/auth/service.js";
import { Session, ViewerData } from "../../lib/auth/session.query.js";
import { EmailRules } from "../../lib/rules/email.js";
import { PasswordRules } from "../../lib/rules/password.js";
import { Routes } from "../../routes/index.js";
import { InputField } from "../../ui/Input.js";
import { AuthFooter, EmailField, SubmitButton, SubmitError } from "./form.component.js";

const Fields = Validation.make({
  email: EmailRules,
  password: PasswordRules,
});

const Message = UiSchema.TaggedEnum({
  EmailChanged: { value: Schema.String },
  PasswordChanged: { value: Password },
  FormSubmitted: {},
  SignInFailed: { error: SignInError },
  SignUpClicked: {},
});

class SignIn extends Command.Service<SignIn>()("auth/SignIn", {
  args: SignInCredentials,
  success: User,
  error: SignInError,
  invalidates: () => [Session, ViewerData],
  writes: (user) => [Session.set({}, Option.some(user))],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const auth = yield* Auth;

      return auth.signIn;
    }),
  );
}

const signIn = (credentials: SignInCredentials) =>
  SignIn.make(credentials).pipe(
    Command.match({
      onSuccess: () => Component.noop,
      onFailure: (error) => Message.SignInFailed({ error }),
    }),
  );

const Form = Html.ref("SignInForm", "form");

export const SignInForm = Html.component({
  name: "SignInForm",
  model: Schema.Struct({
    fields: Fields.State,
    submission: AsyncResult.Schema({ error: SignInError }),
  }),
  message: Message,
  restore: false,
}).make({
  init: () => ({
    fields: Fields.init({ email: "", password: Redacted.make("") }),
    submission: AsyncResult.initial(),
  }),
  update: {
    EmailChanged: ($, { value }) => $.evolve({ fields: Fields.change("email", value), submission: () => AsyncResult.initial() }),
    PasswordChanged: ($, { value }) => $.evolve({ fields: Fields.change("password", value), submission: () => AsyncResult.initial() }),
    FormSubmitted: ($) => {
      if ($.model.submission.waiting) return $.model;

      const fields = Fields.submit($.model.fields);

      return Option.match(Fields.validate(fields).value, {
        onNone: () => $.evolve({ fields: () => fields }).run(FormFocusInvalid.make({ ref: Form })),
        onSome: (credentials) => $.set({ fields, submission: AsyncResult.initial(true) }).run(signIn(credentials)),
      });
    },
    SignInFailed: ($, { error }) => $.evolve({ submission: () => AsyncResult.fail(error) }),
    SignUpClicked: ($) =>
      $.model.submission.waiting
        ? $.model
        : $.run(Router.replace(Routes, Routes.SignUp()).pipe(Command.asNoop)),
  },
  view: (h, { fields, submission }) => {
    const { email, password } = Fields.validate(fields).fields;

    return h.div.class("auth__form").children(
      h.form
        .class("auth__fields")
        .attrs({ method: "post", novalidate: "" })
        .ref(Form)
        .on("submit", Message.FormSubmitted())
        .children(
          EmailField(h, { state: email, readOnly: submission.waiting, onUpdate: Message.EmailChanged }),
          InputField(h, {
            label: "Password",
            state: password,
            attrs: {
              name: "password",
              type: "password",
              autocomplete: "current-password",
              placeholder: "Your password",
            },
            readOnly: submission.waiting,
            props: { value: Redacted.value(password.value) },
            onUpdate: ({ value }) => Message.PasswordChanged({ value: Redacted.make(value) }),
          }),
          SubmitButton(h, { label: "Sign in", submission }),
          SubmitError(h, submission),
        ),
      AuthFooter(h, {
        text: "New to Pawtiful?",
        link: "Create an account",
        href: Routes.SignUp.href(),
        onFollow: Message.SignUpClicked(),
      }),
    );
  },
}).pipe(Component.provide(SignIn.layer));
