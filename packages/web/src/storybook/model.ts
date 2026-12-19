import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import type { Html } from "effect/ui/html";

import { guests } from "./fixtures.js";

export type Message = typeof Message.Type;
export const Message = UiSchema.TaggedEnum({
  ToggledTheme: {},
  ToggledJoin: {},
  PressedSave: {},
  FinishedSaving: {},
  ToggledBringing: { guest: Schema.String },
  ToggledNewcomer: {},
});

/** State for the live demos under each states matrix. */
export type Model = typeof Model.Type;
export const Model = Schema.Struct({
  going: Schema.Boolean,
  saving: Schema.Boolean,
  bringing: Schema.Array(Schema.String),
  newcomerJoined: Schema.Boolean,
});

export const initialModel: Model = {
  going: false,
  saving: false,
  bringing: [guests.william.id],
  newcomerJoined: false,
};

export type H = Html.H<Message>;
