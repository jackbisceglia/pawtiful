import {
  CreateLocationInput,
  Latitude,
  Location,
  LocationAddress,
  Longitude,
} from "@pawtiful/core/modules/locations/contract/schema";
import { Effect, Option, Record, Schema, String } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiSchema, Validation } from "effect/ui";
import { Html } from "effect/ui/html";
import { FormFocusInvalid } from "effect/ui/kit";

import { LocationRequestError } from "../../lib/locations/errors.js";
import { LocationListQuery } from "../../lib/locations/list.query.js";
import { Locations } from "../../lib/locations/service.js";
import { Routes } from "../../routes/index.js";
import { Button, buttonClass } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { InputField } from "../../ui/Input.js";

const input = CreateLocationInput.fields;
const field = <A>(schema: Schema.Codec<A, string>, message: string, required = true) => ({
  required: required ? "This field is required." : undefined,
  isEmpty: (value: string) => String.isEmpty(String.trim(value)),
  rules: [Validation.Rule.fromSchema(Schema.Trim.pipe(Schema.decodeTo(schema)), message)],
});

const Fields = Validation.make({
  title: field(input.title, "Use up to 120 characters."),
  address: field(LocationAddress, "Use up to 160 characters.", false),
  city: field(input.city, "Use up to 100 characters."),
  region: field(input.region, "Use up to 100 characters."),
  zip: field(input.zip, "Use up to 20 characters."),
  country: field(input.country, "Use a two-letter code such as US."),
  latitude: field(Schema.FiniteFromString.pipe(Schema.decodeTo(Latitude)), "Enter a number from −90 to 90."),
  longitude: field(Schema.FiniteFromString.pipe(Schema.decodeTo(Longitude)), "Enter a number from −180 to 180."),
  timezone: field(input.timezone, "Enter a time zone such as America/New_York."),
});

const labels = {
  title: "Park name",
  address: "Street address (optional)",
  city: "City",
  region: "State or region",
  zip: "ZIP or postal code",
  country: "Country code",
  latitude: "Latitude",
  longitude: "Longitude",
  timezone: "Time zone",
} as const;

const FieldName = Schema.Literals(Record.keys(labels));
const Message = UiSchema.TaggedEnum({
  FieldChanged: { name: FieldName, value: Schema.String },
  FormSubmitted: {},
  ParkAdded: {},
  CreationFailed: { error: LocationRequestError },
});

class CreateLocation extends Command.Service<CreateLocation>()("locations/Create", {
  args: CreateLocationInput,
  success: Location,
  error: LocationRequestError,
  invalidates: () => [LocationListQuery],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const locations = yield* Locations;
      return locations.create;
    }),
  );
}

const Form = Html.ref("AddParkForm", "form");
const decode = Schema.decodeUnknownOption(CreateLocationInput);

export const AddParkForm = Html.component({
  name: "AddParkForm",
  model: Schema.Struct({
    fields: Fields.State,
    submission: AsyncResult.Schema({ success: Schema.Void, error: LocationRequestError }),
  }),
  message: Message,
  restore: false,
})
  .make({
    init: () => ({
      fields: Fields.init({
        title: "",
        address: "",
        city: "Brookline",
        region: "MA",
        zip: "",
        country: "US",
        latitude: "",
        longitude: "",
        timezone: "America/New_York",
      }),
      submission: AsyncResult.initial(),
    }),
    update: {
      FieldChanged: ($, { name, value }) =>
        $.model.submission.waiting
          ? $.model
          : $.evolve({
              fields: Fields.change(name, value),
              submission: () => AsyncResult.initial(),
            }),
      FormSubmitted: ($) => {
        if ($.model.submission.waiting || AsyncResult.isSuccess($.model.submission)) return $.model;

        const fields = Fields.submit($.model.fields);
        const payload = Option.flatMap(Fields.validate(fields).value, (values) =>
          decode({
            title: String.trim(values.title),
            address: String.trim(values.address) || null,
            city: String.trim(values.city),
            region: String.trim(values.region),
            zip: String.trim(values.zip),
            country: String.trim(values.country),
            latitude: Number(values.latitude),
            longitude: Number(values.longitude),
            timezone: String.trim(values.timezone),
          }),
        );

        return Option.match(payload, {
          onNone: () => $.evolve({ fields: () => fields }).run(FormFocusInvalid.make({ ref: Form })),
          onSome: (data) =>
            $.set({ fields, submission: AsyncResult.initial(true) }).run(
              CreateLocation.make(data).pipe(
                Command.match({
                  onSuccess: () => Message.ParkAdded(),
                  onFailure: (error) => Message.CreationFailed({ error }),
                }),
              ),
            ),
        });
      },
      ParkAdded: ($) => $.evolve({ submission: () => AsyncResult.success(undefined) }),
      CreationFailed: ($, { error }) => $.evolve({ submission: () => AsyncResult.fail(error) }),
    },
    view: (h, { fields, submission }) => {
      const parks = h.a.class(buttonClass()).attr("href", Routes.Locations.href());
      if (AsyncResult.isSuccess(submission)) {
        return h.div
          .class("card park-form")
          .children(h.p.attr("role", "status").children("Park added."), parks.children("View parks"));
      }
      const states = Fields.validate(fields).fields;

      return h.form
        .class("card park-form")
        .attrs({ method: "post", novalidate: "" })
        .ref(Form)
        .on("submit", Message.FormSubmitted())
        .children(
          FieldName.literals.map((name) =>
            InputField(h, {
              label: labels[name],
              state: states[name],
              attrs: { name, type: "text" },
              readOnly: submission.waiting,
              props: { value: states[name].value },
              onUpdate: ({ value }) => Message.FieldChanged({ name, value }),
            }),
          ),
          AsyncResult.builder(submission)
            .onError((error) =>
              Feedback(
                h,
                error === "AccessDenied"
                  ? "You don’t have permission to add parks. Check your account."
                  : "We couldn’t confirm the save. Check Parks before trying again.",
              ),
            )
            .orNull(),
          h.div
            .class("park-form__actions")
            .children(
              parks.children("Cancel"),
              Button(h, { type: "submit", variant: "primary", label: "Add park", loading: submission.waiting }),
            ),
        );
    },
  })
  .pipe(Component.provide(CreateLocation.layer));
