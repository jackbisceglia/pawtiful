import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import type { Html } from "effect/ui/html";

export const Message = UiSchema.TaggedEnum({
  ToggledTheme: {},
  PickedPalette: { palette: Schema.String },
  CycledPalette: { step: Schema.Literals([1, -1]) },
  // live demos
  ToggledJoin: {},
  PressedSave: {},
  FinishedSaving: {},
  ToggledBringing: { guest: Schema.String },
  ToggledStackGuest: {},
});
export type Message = typeof Message.Type;

/** State for the live demos under each states matrix. */
export const Model = Schema.Struct({
  going: Schema.Boolean,
  saving: Schema.Boolean,
  bringing: Schema.Array(Schema.String),
  williamJoined: Schema.Boolean,
});
export type Model = typeof Model.Type;

export const initialModel: Model = {
  going: false,
  saving: false,
  bringing: ["william"],
  williamJoined: false,
};

export type H = Html.H<Message>;
