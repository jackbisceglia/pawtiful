import { Api } from "@pawtiful/core/modules/api/contract";
import type { Guest } from "@pawtiful/core/modules/guests/contract/schema";
import { GuestId, MAX_ACTIVE_GUESTS_PER_USER } from "@pawtiful/core/modules/guests/contract/schema";
import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { type VisitAttendee, VisitGuestIds, VisitId } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, DateTime, Equal, Layer, Match, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiHttpApi, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { ApiClient } from "../../lib/api/service.js";
import { User } from "../../lib/auth/schema.js";
import { ActiveGuestsQuery, activeGuests } from "../../lib/guests/active.query.js";
import { dayLabel, dayOf, dayRange, minuteOfDay } from "../../lib/visits/day.js";
import { ScheduleQuery, visitBy } from "../../lib/visits/schedule.query.js";
import { Chip } from "../../ui/Badge.js";
import { Button } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { GuestAvatar } from "../../ui/GuestAvatar.js";
import { Loading } from "../../ui/Loading.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";
import { Sheet } from "../../ui/Sheet.js";
import { timeLabel } from "../../ui/Slot.js";
import { WhoList } from "./who-list.component.js";

const Visits = {
  api: Api,
  client: ApiClient,
  group: "visits",
  invalidates: () => [ScheduleQuery],
} as const;

class CreateVisit extends UiHttpApi.CommandService<CreateVisit>()("visits/Create", {
  ...Visits,
  endpoint: "create",
}) {}

class CancelVisit extends UiHttpApi.CommandService<CancelVisit>()("visits/Cancel", {
  ...Visits,
  endpoint: "cancel",
}) {}

type VisitError = typeof VisitError.Type;
const VisitError = Schema.Union([CreateVisit.error, CancelVisit.error]);

const errorMessage = Match.type<VisitError>().pipe(
  Match.tag("Unauthorized", () => "Sign in again to change your visits."),
  Match.tag("LocationNotFound", () => "This park is no longer available."),
  Match.tag("VisitAlreadyExists", () => "You’re already going at this time."),
  Match.tag("VisitAlreadyPassed", () => "This time has passed. Please choose a later one."),
  Match.tag("VisitGuestsInvalid", () => "One of these dogs can’t come anymore. Please refresh the page."),
  Match.tag("EventNotFound", "VisitNotFound", () => "This visit has changed. Please refresh the page."),
  Match.tag("HttpApiClientError", () => "We couldn’t save that. Please try again."),
  Match.exhaustive,
);

const Message = UiSchema.TaggedEnum({
  SlotChanged: {},
  GuestToggled: { id: GuestId },
  GuestPressed: {},
  JoinSubmitted: { guestIds: VisitGuestIds },
  CancelPressed: { visitId: VisitId },
  ChangeSucceeded: { startsAt: Schema.DateTimeUtc },
  ChangeFailed: { startsAt: Schema.DateTimeUtc, error: VisitError },
  SheetClosed: {},
});

const VisitSheetEvents = UiSchema.TaggedEnum({ Closed: {}, GuestRequested: {} });

const settle = (startsAt: DateTime.Utc) =>
  Command.match({
    onSuccess: () => Message.ChangeSucceeded({ startsAt }),
    onFailure: (error: VisitError) => Message.ChangeFailed({ startsAt, error }),
  });

const Definition = Html.component({
  name: "VisitSheet",
  props: Schema.Struct({
    location: Location,
    session: Schema.Option(User),
    now: Schema.DateTimeUtc,
    // Stays set while the sheet closes, so its content doesn't disappear first.
    startsAt: Schema.Option(Schema.DateTimeUtc),
    open: Schema.Boolean,
    addingGuest: Schema.Boolean,
  }),
  slots: ["guestForm"],
  queries: {
    guests: activeGuests,
    schedule: {
      query: ScheduleQuery,
      args: ({ props: { location: { id, timezone }, startsAt } }) =>
        Option.map(startsAt, (startsAt) => ({
          params: { locationId: id },
          query: dayRange(dayOf(startsAt, timezone), timezone),
        })).pipe(Option.getOrUndefined),
    },
  },
  model: Schema.Struct({
    // Every Guest comes unless the User leaves it out, including one added just now.
    leftOut: Schema.Array(GuestId),
    change: AsyncResult.Schema({ error: VisitError }),
  }),
  message: Message,
  events: VisitSheetEvents,
  restore: false,
});

const GuestPicker = Definition.fragment((h, { guests, leftOut }: { guests: readonly Guest[]; leftOut: readonly GuestId[] }) =>
  h.div.class("visit-sheet__guests").attrs({ role: "group", "aria-label": "Who’s coming?" }).children(
    ...Array.map(guests, ({ id, name, photo }) =>
      Chip(h, {
        pressed: !Array.contains(leftOut, id),
        label: name,
        avatar: GuestAvatar(h, { name, photo, size: "sm" }),
        onPress: Message.GuestToggled({ id }),
      }).key(id),
    ),
    guests.length < MAX_ACTIVE_GUESTS_PER_USER &&
      Button(h, { variant: "ghost", icon: "plus", label: "Add a dog", onPress: Message.GuestPressed() }).key("add"),
  ),
);

/** Joins the Event at one time, or changes the User's Visit to it. */
export const VisitSheet = Definition.make({
  init: () => ({ leftOut: [], change: AsyncResult.initial() }),
  onPropsChange: (props, previous) =>
    props.open !== previous.open || !Equal.equals(props.startsAt, previous.startsAt)
      ? Message.SlotChanged()
      : undefined,
  update: {
    SlotChanged: ($) => ($.props.open ? { leftOut: [], change: AsyncResult.initial() } : $.model),
    GuestToggled: ($, { id }) =>
      $.evolve({
        leftOut: (leftOut) =>
          Array.contains(leftOut, id) ? Array.filter(leftOut, (other) => other !== id) : Array.append(leftOut, id),
        change: (change) => (change.waiting ? change : AsyncResult.initial()),
      }),
    GuestPressed: ($) => $.emit(VisitSheetEvents.GuestRequested()),
    JoinSubmitted: ($, { guestIds }) =>
      Option.match($.props.startsAt, {
        onNone: () => $.model,
        onSome: (startsAt) =>
          $.model.change.waiting
            ? $.model
            : $.evolve({ change: () => AsyncResult.initial(true) }).run(
                CreateVisit.make({ payload: { locationId: $.props.location.id, startsAt, guestIds } }).pipe(
                  settle(startsAt),
                  Command.afterRefetch("10 seconds"),
                ),
              ),
      }),
    CancelPressed: ($, { visitId }) =>
      Option.match($.props.startsAt, {
        onNone: () => $.model,
        onSome: (startsAt) =>
          $.model.change.waiting
            ? $.model
            : $.evolve({ change: () => AsyncResult.initial(true) }).run(
                CancelVisit.make({ params: { visitId } }).pipe(settle(startsAt), Command.afterRefetch("10 seconds")),
              ),
      }),
    // The User may have closed the sheet, or opened it for another time, before this answer.
    ChangeSucceeded: ($, { startsAt }) =>
      $.props.open && Equal.equals($.props.startsAt, Option.some(startsAt))
        ? $.evolve({ change: () => AsyncResult.initial() }).emit(VisitSheetEvents.Closed())
        : $.model,
    ChangeFailed: ($, { startsAt, error }) =>
      Equal.equals($.props.startsAt, Option.some(startsAt))
        ? $.evolve({ change: () => AsyncResult.fail(error) })
        : $.model,
    SheetClosed: ($) => $.emit(VisitSheetEvents.Closed()),
  },
  view: (h, { leftOut, change }) => {
    const { location: { title, timezone }, session, now, startsAt, open, addingGuest } = h.props;

    const time = Option.match(startsAt, { onNone: () => "", onSome: (at) => timeLabel(minuteOfDay(at, timezone)) });
    const date = Option.match(startsAt, {
      onNone: () => "",
      onSome: (at) => {
        const { label, date } = dayLabel(dayOf(at, timezone), dayOf(now, timezone));
        return `${label}, ${date}`;
      },
    });
    const visit = Option.all([startsAt, session, AsyncResult.value(h.queries.schedule)]).pipe(
      Option.flatMap(([startsAt, { id }, events]) => visitBy(id, startsAt, events)),
    );

    const Title = (title: string, body: string) => [
      h.h2.class("sheet__title").children(title),
      h.p.class("sheet__body").children(body),
    ];
    const ChangeError = AsyncResult.builder(change)
      .onError((error) => Feedback(h, errorMessage(error)))
      .orNull();

    const GuestForm = () => [...Title("Add your dog", `Then choose who’s coming at ${time}.`), h.slots.guestForm];

    const Join = (guests: readonly Guest[]) => {
      const coming = Array.filter(Array.map(guests, ({ id }) => id), (id) => !Array.contains(leftOut, id));

      return [
        ...Title(`Visit at ${time}`, `${date} at ${title}`),
        GuestPicker(h, { guests, leftOut }),
        Button(h, {
          variant: "primary",
          size: "lg",
          block: true,
          label: "I’m going",
          disabled: coming.length === 0,
          loading: change.waiting,
          onPress: Array.isReadonlyArrayNonEmpty(coming)
            ? Message.JoinSubmitted({ guestIds: VisitGuestIds.make(coming) })
            : undefined,
        }),
        ChangeError,
      ];
    };

    const Going = ({ visitId, guests }: VisitAttendee) => [
      ...Title(`You’re going at ${time}`, `${date} at ${title}`),
      h.div.class("visit-sheet__going").children(
        WhoList(h, Array.map(guests, (guest) => ({ guest, user: { kind: "you" as const } }))),
      ),
      h.div.class("visit-sheet__actions").children(
        Button(h, {
          variant: "danger",
          size: "lg",
          label: "Cancel visit",
          loading: change.waiting,
          onPress: Message.CancelPressed({ visitId }),
        }),
        Button(h, { variant: "primary", size: "lg", label: "Done", onPress: Message.SheetClosed() }),
      ),
      ChangeError,
    ];

    return Sheet(
      h,
      { key: "visit", open, label: `Visit at ${time}`, onClose: Message.SheetClosed() },
      h.div.class("visit-sheet").children(
        Option.match(visit, {
          onSome: Going,
          onNone: () =>
            MatchQueryState(h.queries.guests, {
              onInitial: () => Loading(h, "Loading your dogs…"),
              onFailure: () => Feedback(h, "We couldn’t load your dogs. Please refresh the page."),
              onSuccess: (guests) => (addingGuest || guests.length === 0 ? GuestForm() : Join(guests)),
            }),
        }),
      ),
    );
  },
}).pipe(
  Component.provide(
    Layer.mergeAll(CreateVisit.layer, CancelVisit.layer, ActiveGuestsQuery.layer, ScheduleQuery.layer),
  ),
);
