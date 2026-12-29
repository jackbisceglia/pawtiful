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
import { UpcomingVisitsQuery } from "../../lib/visits/upcoming.query.js";
import { Chip } from "../../ui/Badge.js";
import { Button, buttonClass } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { GuestAvatar } from "../../ui/GuestAvatar.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";
import { Sheet } from "../../ui/Sheet.js";
import { SkeletonText } from "../../ui/Skeleton.js";
import { timeLabel } from "../../ui/Slot.js";
import { TimeForm } from "./time-form.component.js";

const Visits = {
  api: Api,
  client: ApiClient,
  group: "visits",
  invalidates: () => [ScheduleQuery, UpcomingVisitsQuery],
} as const;

class CreateVisit extends UiHttpApi.CommandService<CreateVisit>()("visits/Create", {
  ...Visits,
  endpoint: "create",
}) {}

class UpdateVisit extends UiHttpApi.CommandService<UpdateVisit>()("visits/Update", {
  ...Visits,
  endpoint: "update",
}) {}

class CancelVisit extends UiHttpApi.CommandService<CancelVisit>()("visits/Cancel", {
  ...Visits,
  endpoint: "cancel",
}) {}

type VisitError = typeof VisitError.Type;
const VisitError = Schema.Union([CreateVisit.error, UpdateVisit.error, CancelVisit.error]);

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
  JoinSubmitted: { startsAt: Schema.DateTimeUtc, guestIds: VisitGuestIds },
  GuestsSubmitted: { startsAt: Schema.DateTimeUtc, visitId: VisitId, guestIds: VisitGuestIds },
  MovePressed: { visitId: VisitId },
  MoveDismissed: {},
  MoveSubmitted: { visitId: VisitId, from: Schema.DateTimeUtc, to: Schema.DateTimeUtc },
  MoveSucceeded: { from: Schema.DateTimeUtc, to: Schema.DateTimeUtc },
  CancelPressed: { startsAt: Schema.DateTimeUtc, visitId: VisitId },
  ChangeSucceeded: { startsAt: Schema.DateTimeUtc },
  ChangeFailed: { startsAt: Schema.DateTimeUtc, error: VisitError },
  SheetClosed: {},
});

const VisitSheetEvents = UiSchema.TaggedEnum({
  Closed: {},
  GuestRequested: {},
  VisitMoved: { startsAt: Schema.DateTimeUtc },
});

const settle = (startsAt: DateTime.Utc) =>
  Command.match({
    onSuccess: () => Message.ChangeSucceeded({ startsAt }),
    onFailure: (error: VisitError) => Message.ChangeFailed({ startsAt, error }),
  });

const isOpenAt = (
  { open, startsAt }: { readonly open: boolean; readonly startsAt: Option.Option<DateTime.Utc> },
  time: DateTime.Utc,
) => open && Option.exists(startsAt, Equal.equals(time));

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
    toggled: Schema.Array(GuestId),
    moving: Schema.Option(VisitId),
    change: AsyncResult.Schema({ error: VisitError }),
  }),
  message: Message,
  events: VisitSheetEvents,
  restore: false,
});

type GuestPickerProps = { readonly guests: readonly Guest[]; readonly chosen: readonly GuestId[] };

const GuestPicker = Definition.fragment((h, { guests, chosen }: GuestPickerProps) =>
  h.div.class("visit-sheet__guests").attrs({ role: "group", "aria-label": "Who’s coming?" }).children(
    ...Array.map(guests, ({ id, name, photo }) =>
      Chip(h, {
        pressed: Array.contains(chosen, id),
        label: name,
        avatar: GuestAvatar(h, { name, photo, size: "sm" }),
        onPress: Message.GuestToggled({ id }),
      }).key(id),
    ),
    guests.length < MAX_ACTIVE_GUESTS_PER_USER &&
      Button(h, { variant: "ghost", icon: "plus", label: "Add a dog", onPress: Message.GuestPressed() }).key("add"),
  ),
);

const LoadingGuests = <M>(h: Html.H<M>) =>
  h.div.class("visit-sheet skeleton-in").attr("role", "status").children(
    h.div.class("sheet__title").children(SkeletonText(h, "8em")),
    h.div.class("sheet__body").children(SkeletonText(h, "14em")),
    h.div.class("visit-sheet__guests").children(
      Array.makeBy(2, () => h.span.class("chip skeleton").style({ width: "6.5em" })),
    ),
    h.span.class(buttonClass({ size: "lg", block: true }), "skeleton"),
    h.span.class("sr-only").children("Loading your dogs…"),
  );

const idle = { toggled: [], moving: Option.none(), change: AsyncResult.initial() };

/** Joins the Event at one time, or changes the User's Visit to it. */
export const VisitSheet = Definition.make({
  init: () => idle,
  onPropsChange: (props, previous) =>
    props.open !== previous.open || !Equal.equals(props.startsAt, previous.startsAt)
      ? Message.SlotChanged()
      : undefined,
  update: {
    SlotChanged: ($) => ($.props.open ? idle : $.model),
    GuestToggled: ($, { id }) =>
      $.model.change.waiting
        ? $.model
        : $.evolve({
            toggled: (toggled) =>
              Array.contains(toggled, id) ? Array.filter(toggled, (other) => other !== id) : Array.append(toggled, id),
            change: () => AsyncResult.initial(),
          }),
    GuestPressed: ($) => $.emit(VisitSheetEvents.GuestRequested()),
    JoinSubmitted: ($, { startsAt, guestIds }) =>
      $.model.change.waiting
        ? $.model
        : $.evolve({ change: () => AsyncResult.initial(true) }).run(
            CreateVisit.make({ payload: { locationId: $.props.location.id, startsAt, guestIds } }).pipe(
              settle(startsAt),
              Command.afterRefetch("10 seconds"),
            ),
          ),
    GuestsSubmitted: ($, { startsAt, visitId, guestIds }) =>
      $.model.change.waiting
        ? $.model
        : $.evolve({ change: () => AsyncResult.initial(true) }).run(
            UpdateVisit.make({ params: { visitId }, payload: { guestIds } }).pipe(
              settle(startsAt),
              Command.afterRefetch("10 seconds"),
            ),
          ),
    MovePressed: ($, { visitId }) =>
      $.evolve({ moving: () => Option.some(visitId), change: () => AsyncResult.initial() }),
    MoveDismissed: ($) => $.evolve({ moving: () => Option.none(), change: () => AsyncResult.initial() }),
    MoveSubmitted: ($, { visitId, from, to }) =>
      $.model.change.waiting
        ? $.model
        : $.evolve({ change: () => AsyncResult.initial(true) }).run(
            UpdateVisit.make({ params: { visitId }, payload: { locationId: $.props.location.id, startsAt: to } }).pipe(
              Command.match({
                onSuccess: () => Message.MoveSucceeded({ from, to }),
                onFailure: (error) => Message.ChangeFailed({ startsAt: from, error }),
              }),
              Command.afterRefetch("10 seconds"),
            ),
          ),
    CancelPressed: ($, { startsAt, visitId }) =>
      $.model.change.waiting
        ? $.model
        : $.evolve({ change: () => AsyncResult.initial(true) }).run(
            CancelVisit.make({ params: { visitId } }).pipe(settle(startsAt), Command.afterRefetch("10 seconds")),
          ),
    // The User may have closed the sheet, or opened it for another time, before an answer.
    MoveSucceeded: ($, { from, to }) =>
      isOpenAt($.props, from)
        ? $.evolve({ change: () => AsyncResult.initial() }).emit(VisitSheetEvents.VisitMoved({ startsAt: to }))
        : $.model,
    ChangeSucceeded: ($, { startsAt }) =>
      isOpenAt($.props, startsAt) ? $.set(idle).emit(VisitSheetEvents.Closed()) : $.model,
    ChangeFailed: ($, { startsAt, error }) =>
      isOpenAt($.props, startsAt) ? $.evolve({ change: () => AsyncResult.fail(error) }) : $.model,
    SheetClosed: ($) => $.emit(VisitSheetEvents.Closed()),
  },
  view: (h, { toggled, moving, change }) => {
    const { location: { title, timezone }, session, now, open, addingGuest } = h.props;

    const ChangeError = AsyncResult.builder(change)
      .onError((error) => Feedback(h, errorMessage(error)))
      .orNull();

    const Content = (startsAt: DateTime.Utc) => {
      const time = timeLabel(minuteOfDay(startsAt, timezone));
      const { label, date } = dayLabel(dayOf(startsAt, timezone), dayOf(now, timezone));
      const Title = (heading: string, body = `${label}, ${date} at ${title}`) => [
        h.h2.class("sheet__title").children(heading),
        h.p.class("sheet__body").children(body),
      ];

      const chosenFrom = (guests: readonly Guest[], isComing: (id: GuestId) => boolean) =>
        Array.filter(
          Array.map(guests, ({ id }) => id),
          (id) => isComing(id) !== Array.contains(toggled, id),
        );

      const Join = (guests: readonly Guest[]) => {
        const chosen = chosenFrom(guests, () => true);

        return [
          ...Title(`Visit at ${time}`),
          GuestPicker(h, { guests, chosen }),
          Button(h, {
            variant: "primary",
            size: "lg",
            block: true,
            label: "I’m going",
            disabled: chosen.length === 0,
            loading: change.waiting,
            onPress: Array.isReadonlyArrayNonEmpty(chosen)
              ? Message.JoinSubmitted({ startsAt, guestIds: VisitGuestIds.make(chosen) })
              : undefined,
          }),
          ChangeError,
        ];
      };

      const Going = (guests: readonly Guest[], { visitId, guests: going }: VisitAttendee) => {
        const chosen = chosenFrom(guests, (id) => Array.some(going, (guest) => guest.id === id));

        return [
          ...Title(`You’re going at ${time}`),
          GuestPicker(h, { guests, chosen }),
          h.div.class("visit-sheet__actions").children(
            Button(h, {
              size: "lg",
              label: "Change time",
              disabled: change.waiting,
              onPress: Message.MovePressed({ visitId }),
            }),
            Button(h, {
              size: "lg",
              label: "Cancel visit",
              loading: change.waiting,
              onPress: Message.CancelPressed({ startsAt, visitId }),
            }).class("visit-sheet__cancel"),
          ),
          toggled.length === 0
            ? Button(h, { variant: "primary", size: "lg", block: true, label: "Done", onPress: Message.SheetClosed() })
            : Button(h, {
                variant: "primary",
                size: "lg",
                block: true,
                label: "Save dogs",
                disabled: chosen.length === 0,
                loading: change.waiting,
                onPress: Array.isReadonlyArrayNonEmpty(chosen)
                  ? Message.GuestsSubmitted({ startsAt, visitId, guestIds: VisitGuestIds.make(chosen) })
                  : undefined,
              }),
          ChangeError,
        ];
      };

      const Move = (visitId: VisitId) => [
        ...Title("Change time", `You’re going at ${time} ${label === "Today" ? "today" : `on ${date}`}.`),
        TimeForm(h, {
          props: { startsAt, now, timeZone: timezone, saving: change.waiting },
          onEmit: {
            TimeSubmitted: ({ startsAt: to }) => Message.MoveSubmitted({ visitId, from: startsAt, to }),
            Dismissed: () => Message.MoveDismissed(),
          },
        }),
        ChangeError,
      ];

      const visit = Option.all([session, AsyncResult.value(h.queries.schedule)]).pipe(
        Option.flatMap(([{ id }, events]) => visitBy(id, startsAt, events)),
      );

      if (Option.isSome(moving)) return Move(moving.value);

      return MatchQueryState(h.queries.guests, {
        onInitial: () => LoadingGuests(h),
        onFailure: () => Feedback(h, "We couldn’t load your dogs. Please refresh the page."),
        onSuccess: (guests) =>
          addingGuest || guests.length === 0
            ? [...Title("Add your dog", `Then choose who’s coming at ${time}.`), h.slots.guestForm]
            : Option.match(visit, { onNone: () => Join(guests), onSome: (visit) => Going(guests, visit) }),
      });
    };

    return Sheet(
      h,
      { key: "visit", open, label: "Your visit", onClose: Message.SheetClosed() },
      h.div.class("visit-sheet").children(
        Option.match(h.props.startsAt, { onNone: () => null, onSome: Content }),
      ),
    );
  },
}).pipe(
  Component.provide(
    Layer.mergeAll(
      CreateVisit.layer,
      UpdateVisit.layer,
      CancelVisit.layer,
      ActiveGuestsQuery.layer,
      ScheduleQuery.layer,
    ),
  ),
);
