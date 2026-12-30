import { Match, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { SavedLocationsQuery } from "../../lib/locations/saved.query.js";
import { Button } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";

const Message = UiSchema.TaggedEnum({ RetryClicked: {} });
const Retry = Command.make("locations/Retry", {}, () => SavedLocationsQuery.invalidate());

export const SavedLocationsError = Html.component({
  name: "SavedLocationsError",
  props: Schema.Struct({ error: SavedLocationsQuery.error, waiting: Schema.Boolean }),
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  update: { RetryClicked: ($) => $.run(Retry.make().pipe(Command.asNoop)) },
  view: (h) =>
    h.div.class("card empty empty--action").children(
      Feedback(h, Match.value(h.props.error).pipe(
        Match.tag("Unauthorized", () => "Sign in again to see My Parks."),
        Match.tag("HttpApiClientError", () => "We couldn’t load My Parks."),
        Match.exhaustive,
      )),
      Button(h, { label: "Try again", size: "sm", onPress: Message.RetryClicked(), loading: h.props.waiting }),
    ),
});
