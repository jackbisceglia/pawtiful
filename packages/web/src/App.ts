import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

const AppMessage = UiSchema.TaggedEnum({});

export const App = Html.component({
  name: "PawtifulApp",
  model: Schema.Struct({}),
  message: AppMessage,
}).make({
  init: () => ({}),
  update: {},
  view: (h) =>
    h.main.children(
      h.h1.children("Pawtiful"),
      h.p.children("Location-based visit coordination."),
    ),
});
