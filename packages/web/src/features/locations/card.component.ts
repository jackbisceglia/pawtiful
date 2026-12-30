import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { DateTime, Effect, Layer, Option, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { dayOf } from "../../lib/visits/day.js";
import { scheduleArgs, ScheduleQuery } from "../../lib/visits/schedule.query.js";
import { Routes } from "../../routes/index.js";
import { Icon } from "../../ui/Icon.js";
import { Wash } from "./wash.component.js";

const Message = UiSchema.TaggedEnum({ LinkTargeted: {} });

class PrefetchSchedule extends Command.Service<PrefetchSchedule>()("locations/PrefetchSchedule", {
  args: { id: Location.fields.id, timezone: Location.fields.timezone },
  success: Schema.Void,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const context = yield* Effect.context<ScheduleQuery>();

      return (location) => DateTime.now.pipe(
        Effect.flatMap((now) => ScheduleQuery.prefetch(scheduleArgs(location, dayOf(now, location.timezone)))),
        Effect.provide(context),
      );
    }),
  );
}

export const SchedulePrefetchLayer = Layer.provide(PrefetchSchedule.layer, ScheduleQuery.layer);

export const LocationCard = Html.component({
  name: "LocationCard",
  props: Schema.Struct({
    location: Location,
    heading: Schema.Literals(["h2", "h3"]),
    saved: Schema.Option(Schema.Boolean),
  }),
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  update: {
    LinkTargeted: ($) => $.run(PrefetchSchedule.make($.props.location).pipe(Command.asNoop)),
  },
  view: (h) => {
    const { location: { id, title, city, region }, heading, saved } = h.props;

    return h.li.children(
      h.a
        .class("card card--interactive row parks__location")
        .attr("href", Routes.Location.href({ params: { id } }))
        .on("pointerenter", Message.LinkTargeted())
        .on("focus", Message.LinkTargeted())
        .children(
          Wash(h, "hover"),
          Wash(h, "press"),
          h.div.class("row__body").children(
            h[heading].class("parks__name").children(
              title,
              Option.isSome(saved) && h.span.class("parks__marker").children(
                saved.value && Icon(h, "star"),
                saved.value && h.span.class("sr-only").children("In My Parks"),
              ),
            ),
            h.p.class("parks__address").children(`${city}, ${region}`),
          ),
          Icon(h, "chevronRight"),
        ),
    );
  },
});
