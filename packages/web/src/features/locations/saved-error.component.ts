import { Match, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Session } from "../../lib/auth/session.query.js";
import { SavedLocationsQuery } from "../../lib/locations/saved.query.js";
import { Button } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";

const Message = UiSchema.TaggedEnum({ RetryClicked: {} });
const Recheck = Command.make("locations/RetrySession", {}, () => Session.invalidate());
const Retry = Command.make("locations/Retry", {}, () => SavedLocationsQuery.invalidate());

export const SavedLocationsError = Html.component({
  name: "SavedLocationsError",
  props: Schema.Struct({ error: SavedLocationsQuery.error, waiting: Schema.Boolean }),
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  update: {
    RetryClicked: ($) => Match.value($.props.error).pipe(
      Match.tag("Unauthorized", () => $.run(Recheck.make().pipe(Command.asNoop))),
      Match.tag("HttpApiClientError", () => $.run(Retry.make().pipe(Command.asNoop))),
      Match.exhaustive,
    ),
  },
  view: (h) =>
    h.div.class("card empty empty--action").children(
      Feedback(h, Match.value(h.props.error).pipe(
        Match.tag("Unauthorized", () => "We couldn’t confirm access to My Parks."),
        Match.tag("HttpApiClientError", () => "We couldn’t load My Parks."),
        Match.exhaustive,
      )),
      Button(h, { label: "Try again", size: "sm", onPress: Message.RetryClicked(), loading: h.props.waiting }),
    ),
});
