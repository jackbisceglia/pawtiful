import { Array, DateTime, Equal, Option, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { addDays, Day, dayLabel, dayOf, isPast, minuteOfDay, slotsOf } from "../../lib/visits/day.js";
import { Button } from "../../ui/Button.js";
import { Icon } from "../../ui/Icon.js";
import { timeLabel } from "../../ui/Slot.js";
import { DayBar } from "./day-bar.component.js";

const Message = UiSchema.TaggedEnum({
  DayChanged: { days: Schema.Literals([-1, 1]) },
  TimeChanged: { value: Schema.String },
  FormSubmitted: {},
  BackPressed: {},
});

const TimeFormEvents = UiSchema.TaggedEnum({ TimeSubmitted: { startsAt: Schema.DateTimeUtc }, Dismissed: {} });

type Clock = { readonly now: DateTime.Utc; readonly timeZone: DateTime.TimeZone };

const timesOf = (day: Day, { now, timeZone }: Clock) =>
  Array.filter(slotsOf(day, timeZone), (startsAt) => !isPast(startsAt, now));

const valueOf = (startsAt: DateTime.Utc) => DateTime.formatIso(startsAt);

/** The same time on another day, or the first one left when it has passed. */
const sameTime = (startsAt: DateTime.Utc, day: Day, clock: Clock) => {
  const times = timesOf(day, clock);
  const minute = minuteOfDay(startsAt, clock.timeZone);

  return Array.findFirst(times, (time) => minuteOfDay(time, clock.timeZone) >= minute).pipe(
    Option.orElse(() => Array.last(times)),
  );
};

/** Chooses another day and time for a Visit. */
export const TimeForm = Html.component({
  name: "TimeForm",
  props: Schema.Struct({
    startsAt: Schema.DateTimeUtc,
    now: Schema.DateTimeUtc,
    timeZone: Schema.TimeZone,
    saving: Schema.Boolean,
  }),
  model: Schema.Struct({ startsAt: Schema.DateTimeUtc }),
  message: Message,
  events: TimeFormEvents,
  restore: false,
}).make({
  init: ({ props: { startsAt } }) => ({ startsAt }),
  update: {
    DayChanged: ($, { days }) => {
      const { startsAt } = $.model;
      const day = addDays(dayOf(startsAt, $.props.timeZone), days);

      return Option.match(sameTime(startsAt, day, $.props), {
        onNone: () => $.model,
        onSome: (startsAt) => $.set({ startsAt }),
      });
    },
    TimeChanged: ($, { value }) =>
      Option.match(DateTime.make(value), {
        onNone: () => $.model,
        onSome: (startsAt) => $.set({ startsAt: DateTime.toUtc(startsAt) }),
      }),
    FormSubmitted: ($) =>
      $.props.saving ? $.model : $.emit(TimeFormEvents.TimeSubmitted({ startsAt: $.model.startsAt })),
    BackPressed: ($) => $.emit(TimeFormEvents.Dismissed()),
  },
  view: (h, { startsAt }) => {
    const { now, timeZone, saving } = h.props;
    const day = dayOf(startsAt, timeZone);
    const today = dayOf(now, timeZone);

    return h.form
      .class("time-form")
      .attr("method", "post")
      .on("submit", Message.FormSubmitted())
      .children(
        DayBar(h, {
          ...dayLabel(day, today),
          first: day <= today,
          onPrevious: Message.DayChanged({ days: -1 }),
          onNext: Message.DayChanged({ days: 1 }),
        }),
        h.label.class("field time-form__time").children(
          "Time",
          h.span.class("time-form__select").children(
            h.select
              .class("input")
              .attrs({ name: "time" })
              .value(valueOf(startsAt))
              .on("change", ({ value }) => Message.TimeChanged({ value }))
              .children(
                ...Array.map(timesOf(day, { now, timeZone }), (time) =>
                  h.option
                    .key(valueOf(time))
                    .attr("value", valueOf(time))
                    .children(timeLabel(minuteOfDay(time, timeZone))),
                ),
              ),
            Icon(h, "chevronDown"),
          ),
        ),
        h.div.class("visit-sheet__actions").children(
          Button(h, { size: "lg", label: "Back", onPress: Message.BackPressed() }),
          Button(h, {
            type: "submit",
            variant: "primary",
            size: "lg",
            label: "Move visit",
            disabled: Equal.equals(startsAt, h.props.startsAt),
            loading: saving,
          }),
        ),
      );
  },
});
