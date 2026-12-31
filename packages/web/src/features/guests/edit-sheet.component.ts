import { PhotoUrl } from "@pawtiful/core/lib/schema";
import { Api } from "@pawtiful/core/modules/api/contract";
import { UpdateGuestRequest } from "@pawtiful/core/modules/api/contract/guests";
import { Guest, GuestNameFromString } from "@pawtiful/core/modules/guests/contract/schema";
import { Array, Match, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiHttpApi, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";

import { ApiClient } from "../../lib/api/service.js";
import { ActiveGuestsQuery } from "../../lib/guests/active.query.js";
import { GuestNameRules, GuestPhotoRules } from "../../lib/rules/guest.js";
import { ScheduleQuery } from "../../lib/visits/schedule.query.js";
import { Button } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { InputField } from "../../ui/Input.js";
import { Sheet } from "../../ui/Sheet.js";
import { ArchiveGuestDialog } from "./archive.component.js";
import { PHOTO_UNREADABLE, PhotoField } from "./photo-field.component.js";
import { ReadPhoto } from "./read-photo.command.js";

// An invalid name disables the button, so the error can't wait for a submit.
const Fields = Validation.make({ name: GuestNameRules, photo: GuestPhotoRules }, { mode: "onChange" });

class UpdateGuest extends UiHttpApi.CommandService<UpdateGuest>()("guests/Update", {
  api: Api,
  client: ApiClient,
  group: "guests",
  endpoint: "update",
  invalidates: () => [ActiveGuestsQuery, ScheduleQuery],
}) {}

const Message = UiSchema.TaggedEnum({
  SheetOpened: { sameGuest: Schema.Boolean },
  SheetClosed: {},
  NameChanged: { value: Schema.String },
  PhotoChosen: { files: Schema.Array(Schema.instanceOf(File)) },
  PhotoRead: { opening: Schema.Int, photo: Schema.Option(PhotoUrl) },
  FormSubmitted: {},
  GuestSaved: { opening: Schema.Int },
  GuestFailed: { opening: Schema.Int, error: UpdateGuest.error },
  GuestArchived: {},
});

const EditGuestSheetEvents = UiSchema.TaggedEnum({ Closed: {} });

const decodeName = Schema.decodeOption(GuestNameFromString);
const hasChanges = Schema.is(UpdateGuestRequest);

/** What to send, or nothing when the draft is invalid or matches the Guest. */
const changesTo = (guest: Guest, draft: typeof Fields.State.Type["values"]) =>
  Option.all({ name: decodeName(draft.name), photo: draft.photo }).pipe(
    Option.map(({ name, photo }) => ({
      ...(name !== guest.name && { name }),
      ...(photo !== guest.photo && { photo }),
    })),
    Option.filter(hasChanges),
  );

const errorMessage = Match.type<typeof UpdateGuest.error.Type>().pipe(
  Match.tag("Unauthorized", () => "Sign in again to save your changes."),
  Match.tag("GuestNotFound", "GuestArchived", () => "This dog was removed. Please refresh the page."),
  Match.tag("HttpApiClientError", () => "We couldn’t save your changes. Please try again."),
  Match.exhaustive,
);

const draftOf = ({ name, photo }: Guest, opening: number) => ({
  opening,
  fields: Fields.init({ name, photo: Option.some(photo) }),
  readingPhoto: false,
  submission: AsyncResult.initial(),
});

/** Edits or archives one of the User's Guests. */
export const EditGuestSheet = Html.component({
  name: "EditGuestSheet",
  props: Schema.Struct({ id: Schema.String, guest: Guest, open: Schema.Boolean }),
  model: Schema.Struct({
    // Late answers name the opening they belong to, so they can't touch another draft.
    opening: Schema.Int,
    fields: Fields.State,
    readingPhoto: Schema.Boolean,
    submission: AsyncResult.Schema({ success: Schema.Void, error: UpdateGuest.error }),
  }),
  message: Message,
  events: EditGuestSheetEvents,
  restore: false,
  children: ($) => ({
    // Bound here, so closing the sheet doesn't cancel an archive in progress.
    archiveGuest: Component.child(ArchiveGuestDialog, {
      props: { guest: $.props.guest, disabled: $.model.submission.waiting },
      onEmit: { GuestArchived: () => Message.GuestArchived() },
    }),
  }),
}).make({
  init: ($) => draftOf($.props.guest, 0),
  onPropsChange: (props, previous) => {
    const sameGuest = props.guest.id === previous.guest.id;

    return props.open && !(previous.open && sameGuest) ? Message.SheetOpened({ sameGuest }) : undefined;
  },
  update: {
    // A Guest reopened while saving keeps its draft, in case the save fails.
    SheetOpened: ($, { sameGuest }) =>
      sameGuest && $.model.submission.waiting ? $.model : draftOf($.props.guest, $.model.opening + 1),
    SheetClosed: ($) => $.emit(EditGuestSheetEvents.Closed()),
    NameChanged: ($, { value }) =>
      $.evolve({ fields: Fields.change("name", value), submission: () => AsyncResult.initial() }),
    PhotoChosen: ($, { files }) =>
      Option.match(Array.head(files), {
        onNone: () => $.model,
        onSome: (file) =>
          $.evolve({ readingPhoto: () => true, submission: () => AsyncResult.initial() }).run(
            ReadPhoto.make({ file }).pipe(
              Command.map((photo) => Message.PhotoRead({ opening: $.model.opening, photo })),
            ),
          ),
      }),
    PhotoRead: ($, { opening, photo }) =>
      opening === $.model.opening
        ? $.evolve({
            readingPhoto: () => false,
            fields: Option.match(photo, {
              onNone: () => Fields.reject({ photo: [PHOTO_UNREADABLE] }),
              onSome: (photo) => Fields.change("photo", Option.some(photo)),
            }),
          })
        : $.model,
    FormSubmitted: ($) => {
      const { opening, fields, readingPhoto, submission } = $.model;
      if (submission.waiting || readingPhoto) return $.model;

      return Option.match(changesTo($.props.guest, fields.values), {
        onNone: () => $.model,
        onSome: (payload) =>
          $.evolve({ submission: () => AsyncResult.initial(true) }).run(
            UpdateGuest.make({ params: { guestId: $.props.guest.id }, payload }).pipe(
              Command.match({
                onSuccess: () => Message.GuestSaved({ opening }),
                onFailure: (error) => Message.GuestFailed({ opening, error }),
              }),
              Command.afterRefetch("10 seconds"),
            ),
          ),
      });
    },
    GuestSaved: ($, { opening }) =>
      opening === $.model.opening
        ? $.evolve({ submission: () => AsyncResult.success(undefined) }).emit(EditGuestSheetEvents.Closed())
        : $.model,
    GuestFailed: ($, { opening, error }) =>
      opening === $.model.opening ? $.evolve({ submission: () => AsyncResult.fail(error) }) : $.model,
    GuestArchived: ($) => $.emit(EditGuestSheetEvents.Closed()),
  },
  view: (h, { fields, readingPhoto, submission }) => {
    const { id, guest, open } = h.props;
    const { name, photo } = Fields.validate(fields).fields;

    return Sheet(
      h,
      {
        id,
        open,
        title: "Edit dog",
        description: "Other people will see your dog’s name and photo.",
        onClose: Message.SheetClosed(),
      },
      h.form
        .class("guest-form")
        .attrs({ method: "post", novalidate: "" })
        .on("submit", Message.FormSubmitted())
        .children(
          PhotoField(h, {
            state: photo,
            disabled: submission.waiting,
            onChoose: (files) => Message.PhotoChosen({ files }),
          }),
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
            label: "Save changes",
            disabled: readingPhoto || Option.isNone(changesTo(guest, fields.values)),
            // Stays through the exit, so the label doesn't come back as the sheet leaves.
            loading: submission.waiting || AsyncResult.isSuccess(submission),
          }),
          AsyncResult.builder(submission)
            .onError((error) => Feedback(h, errorMessage(error)))
            .orNull(),
        ),
      h.children.archiveGuest(),
    );
  },
}).pipe(Component.provide(UpdateGuest.layer));
