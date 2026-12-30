import { PhotoUrl } from "@pawtiful/core/lib/schema";
import { Api } from "@pawtiful/core/modules/api/contract";
import { Guest, GuestNameFromString } from "@pawtiful/core/modules/guests/contract/schema";
import { Array, Effect, Match, Option, Schema, String } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiHttpApi, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { Field, fieldValidationProps, FormFocusInvalid } from "effect/ui/kit";

import { ApiClient } from "../../lib/api/service.js";
import { ActiveGuestsQuery } from "../../lib/guests/active.query.js";
import { readPhoto } from "../../lib/guests/photo.js";
import { GuestNameRules, GuestPhotoRules } from "../../lib/rules/guest.js";
import { Avatar, EmptyAvatar } from "../../ui/Avatar.js";
import { Button, buttonClass } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { FieldError, InputField } from "../../ui/Input.js";

const Fields = Validation.make({ name: GuestNameRules, photo: GuestPhotoRules });

class CreateGuest extends UiHttpApi.CommandService<CreateGuest>()("guests/Create", {
  api: Api,
  client: ApiClient,
  group: "guests",
  endpoint: "create",
  invalidates: () => [ActiveGuestsQuery],
}) {}

const Message = UiSchema.TaggedEnum({
  NameChanged: { value: Schema.String },
  PhotoChosen: { files: Schema.Array(Schema.instanceOf(File)) },
  PhotoRead: { photo: PhotoUrl },
  PhotoFailed: {},
  FormSubmitted: {},
  GuestCreated: { guest: Guest },
  GuestFailed: { error: CreateGuest.error },
});

const GuestFormEvents = UiSchema.TaggedEnum({ GuestAdded: { guest: Guest } });

const ReadPhoto = Command.make(
  "guests/ReadPhoto",
  { args: { file: Schema.instanceOf(File) }, mode: "switch" },
  ({ file }) =>
    readPhoto(file).pipe(
      Effect.match({
        onSuccess: (photo) => Message.PhotoRead({ photo }),
        onFailure: () => Message.PhotoFailed(),
      }),
    ),
);

const createGuest = ({ name, photo }: { readonly name: string; readonly photo: string }) =>
  CreateGuest.make({
    payload: { name: GuestNameFromString.make(String.trim(name)), photo: PhotoUrl.make(photo) },
  }).pipe(
    Command.match({
      onSuccess: (guest) => Message.GuestCreated({ guest }),
      onFailure: (error) => Message.GuestFailed({ error }),
    }),
    Command.afterRefetch("10 seconds"),
  );

const errorMessage = Match.type<typeof CreateGuest.error.Type>().pipe(
  Match.tag("Unauthorized", () => "Sign in again to add your dog."),
  Match.tag("GuestLimitReached", ({ limit }) => `You already have ${limit.toString()} dogs, which is the limit.`),
  Match.tag("HttpApiClientError", () => "We couldn’t add your dog. Please try again."),
  Match.exhaustive,
);

const Form = Html.ref("GuestForm", "form");

/** Adds a dog for the signed-in User. */
export const GuestForm = Html.component({
  name: "GuestForm",
  model: Schema.Struct({
    fields: Fields.State,
    submission: AsyncResult.Schema({ error: CreateGuest.error }),
  }),
  message: Message,
  events: GuestFormEvents,
  restore: false,
}).make({
  init: () => ({ fields: Fields.init({ name: "", photo: "" }), submission: AsyncResult.initial() }),
  update: {
    NameChanged: ($, { value }) =>
      $.evolve({ fields: Fields.change("name", value), submission: () => AsyncResult.initial() }),
    PhotoChosen: ($, { files }) =>
      Option.match(Array.head(files), { onNone: () => $.model, onSome: (file) => $.run(ReadPhoto.make({ file })) }),
    PhotoRead: ($, { photo }) =>
      $.evolve({ fields: Fields.change("photo", photo), submission: () => AsyncResult.initial() }),
    PhotoFailed: ($) =>
      $.evolve({
        fields: (fields) =>
          Fields.reject(Fields.change("photo", "")(fields), {
            photo: ["We couldn’t open that photo. Try a JPEG or PNG."],
          }),
        submission: () => AsyncResult.initial(),
      }),
    FormSubmitted: ($) => {
      if ($.model.submission.waiting) return $.model;

      const fields = Fields.submit($.model.fields);

      return Option.match(Fields.validate(fields).value, {
        onNone: () => $.evolve({ fields: () => fields }).run(FormFocusInvalid.make({ ref: Form })),
        onSome: (guest) => $.set({ fields, submission: AsyncResult.initial(true) }).run(createGuest(guest)),
      });
    },
    GuestCreated: ($, { guest }) => $.emit(GuestFormEvents.GuestAdded({ guest })),
    GuestFailed: ($, { error }) => $.evolve({ submission: () => AsyncResult.fail(error) }),
  },
  view: (h, { fields, submission }) => {
    const { name, photo } = Fields.validate(fields).fields;
    const hasPhoto = String.isNonEmpty(photo.value);

    return h.form
      .class("guest-form")
      .attrs({ method: "post", novalidate: "" })
      .ref(Form)
      .on("submit", Message.FormSubmitted())
      .children(
        Field(h, {
          key: "photo",
          props: { ...fieldValidationProps(photo), disabled: submission.waiting },
          view: (field) =>
            field.root(h.div.class("field guest-form__photo")).children(
              field
                .control(h.input)
                .class("sr-only")
                .attrs({ type: "file", name: "photo", accept: "image/*", "aria-required": "true" })
                .value("")
                .on("change", ({ files }) => Message.PhotoChosen({ files })),
              field.label(h.label).children(
                hasPhoto
                  ? Avatar(h, { size: "xl", name: "Your dog’s photo", src: photo.value })
                  : EmptyAvatar(h, "xl"),
                h.span
                  .class(buttonClass({ size: "sm" }))
                  .children(hasPhoto ? "Change photo" : "Choose a photo"),
              ),
              field.error(FieldError(h, photo)),
            ),
        }),
        InputField(h, {
          label: "Name",
          hint: "Other people at the park will see your dog’s name and photo.",
          state: name,
          attrs: { name: "guest-name", type: "text", autocomplete: "off" },
          readOnly: submission.waiting,
          props: { value: name.value },
          onUpdate: Message.NameChanged,
        }),
        Button(h, {
          type: "submit",
          variant: "primary",
          size: "lg",
          block: true,
          label: "Add dog",
          loading: submission.waiting,
        }),
        AsyncResult.builder(submission)
          .onError((error) => Feedback(h, errorMessage(error)))
          .orNull(),
      );
  },
}).pipe(Component.provide(CreateGuest.layer));
