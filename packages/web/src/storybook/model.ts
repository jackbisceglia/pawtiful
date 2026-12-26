import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Guests } from "./fixtures.js";

const Typed = Schema.Struct({
  name: Schema.String,
  breed: Schema.String,
  email: Schema.String,
  password: Schema.String,
});

export type Message = typeof Message.Type;
export const Message = UiSchema.TaggedEnum({
  ToggledTheme: {},
  ToggledJoin: {},
  PressedSave: {},
  FinishedSaving: {},
  ToggledBringing: { guest: Schema.String },
  ToggledNewcomer: {},
  TypedField: { field: Schema.Literals(["name", "breed", "email", "password"]), value: Schema.String },
});

export type Model = typeof Model.Type;
export const Model = Schema.Struct({
  going: Schema.Boolean,
  saving: Schema.Boolean,
  bringing: Schema.Array(Schema.String),
  newcomerJoined: Schema.Boolean,
  typed: Typed,
});

export const initialModel: Model = {
  going: false,
  saving: false,
  bringing: [Guests.william.id],
  newcomerJoined: false,
  typed: { name: "", breed: "", email: "", password: "" },
};

export type H = Html.H<Message>;
