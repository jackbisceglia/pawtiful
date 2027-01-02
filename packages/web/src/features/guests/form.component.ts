import { PhotoUrl } from "@pawtiful/core/lib/schema";
import { Api } from "@pawtiful/core/modules/api/contract";
import { type CreateGuestInput, GuestNameFromString } from "@pawtiful/core/modules/guests/contract/schema";
import { Array, Match, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiHttpApi, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { FormFocusInvalid } from "effect/ui/kit";

import { ApiClient } from "../../lib/api/service.js";
import { ActiveGuestsQuery } from "../../lib/guests/active.query.js";
import { GuestNameRules, GuestPhotoRules } from "../../lib/rules/guest.js";
import { Button } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { InputField } from "../../ui/Input.js";
import { PHOTO_UNREADABLE, PhotoField } from "./photo-field.component.js";
import { ReadPhoto } from "./read-photo.command.js";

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
  GuestCreated: {},
  GuestFailed: { error: CreateGuest.error },
});

const GuestFormEvents = UiSchema.TaggedEnum({ GuestAdded: {} });

const choosePhoto = (file: File) =>
  ReadPhoto.make({ file }).pipe(
    Command.map(
      Option.match({
        onNone: () => Message.PhotoFailed(),
        onSome: (photo) => Message.PhotoRead({ photo }),
      }),
    ),
  );

const createGuest = (payload: CreateGuestInput) =>
  CreateGuest.make({ payload }).pipe(
    Command.match({
      onSuccess: () => Message.GuestCreated(),
      onFailure: (error) => Message.GuestFailed({ error }),
    }),
    Command.afterRefetch("10 seconds"),
  );

const decodeName = Schema.decodeOption(GuestNameFromString);

const errorMessage = Match.type<typeof CreateGuest.error.Type>().pipe(
  Match.tag("Unauthorized", () => "Sign in again to add your dog."),
  Match.tag("GuestLimitReached", ({ limit }) => `You already have ${limit.toString()} dogs, which is the limit.`),
  Match.tag("HttpApiClientError", () => "We couldn’t add your dog. Please try again."),
  Match.exhaustive,
);

const Form = Html.ref("GuestForm", "form");

const blank = { fields: Fields.init({ name: "", photo: Option.none() }), submission: AsyncResult.initial() };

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
  init: () => blank,
  update: {
    NameChanged: ($, { value }) =>
      $.evolve({ fields: Fields.change("name", value), submission: () => AsyncResult.initial() }),
    PhotoChosen: ($, { files }) =>
      Option.match(Array.head(files), { onNone: () => $.model, onSome: (file) => $.run(choosePhoto(file)) }),
    PhotoRead: ($, { photo }) =>
      $.evolve({ fields: Fields.change("photo", Option.some(photo)), submission: () => AsyncResult.initial() }),
    PhotoFailed: ($) =>
      $.evolve({
        fields: (fields) =>
          Fields.reject(Fields.change("photo", Option.none())(fields), {
            photo: [PHOTO_UNREADABLE],
          }),
        submission: () => AsyncResult.initial(),
      }),
    FormSubmitted: ($) => {
      if ($.model.submission.waiting) return $.model;

      const fields = Fields.submit($.model.fields);

      const guest = Option.flatMap(Fields.validate(fields).value, ({ name, photo }) =>
        Option.all({ name: decodeName(name), photo }),
      );

      return Option.match(guest, {
        onNone: () => $.evolve({ fields: () => fields }).run(FormFocusInvalid.make({ ref: Form })),
        onSome: (guest) => $.set({ fields, submission: AsyncResult.initial(true) }).run(createGuest(guest)),
      });
    },
    GuestCreated: ($) => $.set(blank).emit(GuestFormEvents.GuestAdded()),
    GuestFailed: ($, { error }) => $.evolve({ submission: () => AsyncResult.fail(error) }),
  },
  view: (h, { fields, submission }) => {
    const { name, photo } = Fields.validate(fields).fields;

    return h.form
      .class("guest-form")
      .attrs({ method: "post", novalidate: "" })
      .ref(Form)
      .on("submit", Message.FormSubmitted())
      .children(
        PhotoField(h, { state: photo, disabled: submission.waiting, onChoose: (files) => Message.PhotoChosen({ files }) }),
        InputField(h, {
          label: "Name",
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
