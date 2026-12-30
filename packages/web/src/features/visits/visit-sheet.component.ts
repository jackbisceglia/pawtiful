import { Api } from "@pawtiful/core/modules/api/contract";
import { EventId } from "@pawtiful/core/modules/events/contract/schema";
import { type Guest, GuestId } from "@pawtiful/core/modules/guests/contract/schema";
import { Location, LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { VisitAttendee, VisitGuestIds, VisitId, type VisitWithEvent } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, DateTime, Equal, Layer, Match, Option, Order, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, UiHttpApi, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { ApiClient } from "../../lib/api/service.js";
import { User } from "../../lib/auth/schema.js";
import { ActiveGuestsQuery } from "../../lib/guests/active.query.js";
import { dayLabel, dayOf, minuteOfDay } from "../../lib/visits/day.js";
import { ScheduleQuery, visitBy } from "../../lib/visits/schedule.query.js";
import { UpcomingVisitsQuery } from "../../lib/visits/upcoming.query.js";
import { Chip } from "../../ui/Badge.js";
import { Button } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { GuestAvatar } from "../../ui/GuestAvatar.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";
import { Sheet } from "../../ui/Sheet.js";
import { timeLabel } from "../../ui/Slot.js";
import { WhoList } from "./who-list.component.js";

const Visits = {
  api: Api,
  client: ApiClient,
  group: "visits",
  invalidates: ({ userId }: { readonly userId: User["id"] }) => [
    ScheduleQuery,
    UpcomingVisitsQuery.entry({ userId }),
  ],
} as const;

// A cancellation can arrive before the dashboard replaces the temporary IDs.
const withoutSlot = (visits: readonly VisitWithEvent[], locationId: LocationId, startsAt: DateTime.Utc) =>
  Array.filter(visits, ({ event }) => event.locationId !== locationId || !Equal.equals(event.startsAt, startsAt));

class CreateVisit extends UiHttpApi.CommandService<CreateVisit>()("visits/Create", {
  ...Visits,
  endpoint: "create",
  args: { userId: User.fields.id, location: Location, startsAt: Schema.DateTimeUtc, guestIds: VisitGuestIds, now: Schema.DateTimeUtc },
  request: ({ location, startsAt, guestIds }) => ({ payload: { locationId: location.id, startsAt, guestIds } }),
  optimistic: ({ userId, location, startsAt, guestIds, now }) => {
    const eventId = EventId.make(crypto.randomUUID());
    const timestamps = { createdAt: now, updatedAt: now };
    const visit: VisitWithEvent = {
      id: VisitId.make(crypto.randomUUID()), userId, eventId, guestIds, ...timestamps,
      event: {
        id: eventId, locationId: location.id, location, startsAt, ...timestamps,
        _tag: "implicit", details: { _tag: "implicit" },
      },
    };

    return [
      UpcomingVisitsQuery.patch({ userId }, (visits) =>
        Array.sort(
          Array.append(withoutSlot(visits, location.id, startsAt), visit),
          Order.Struct({ event: Order.Struct({ startsAt: DateTime.Order }) }),
        ),
      ),
    ];
  },
}) {}

class CancelVisit extends UiHttpApi.CommandService<CancelVisit>()("visits/Cancel", {
  ...Visits,
  endpoint: "cancel",
  args: { userId: User.fields.id, visitId: VisitId, locationId: LocationId, startsAt: Schema.DateTimeUtc },
  request: ({ visitId }) => ({ params: { visitId } }),
  optimistic: ({ userId, locationId, startsAt }) => [
    UpcomingVisitsQuery.patch({ userId }, (visits) => withoutSlot(visits, locationId, startsAt)),
  ],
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
  JoinSubmitted: { startsAt: Schema.DateTimeUtc, guestIds: Schema.Array(GuestId) },
  CancelPressed: { startsAt: Schema.DateTimeUtc, visit: VisitAttendee },
  ChangeSucceeded: { startsAt: Schema.DateTimeUtc },
  ChangeFailed: { startsAt: Schema.DateTimeUtc, error: VisitError },
  SheetClosed: {},
});

const VisitSheetEvents = UiSchema.TaggedEnum({ Closed: {} });

const settle = (startsAt: DateTime.Utc) =>
  Command.match({
    onSuccess: () => Message.ChangeSucceeded({ startsAt }),
    onFailure: (error: VisitError) => Message.ChangeFailed({ startsAt, error }),
  });

const isOpenAt = (
  { open, startsAt }: { readonly open: boolean; readonly startsAt: Option.Option<DateTime.Utc> },
  time: DateTime.Utc,
) => open && Option.contains(startsAt, time);

const Definition = Html.component({
  name: "VisitSheet",
  props: Schema.Struct({
    location: Location,
    events: AsyncResult.Schema(ScheduleQuery),
    user: User,
    now: Schema.DateTimeUtc,
    startsAt: Schema.Option(Schema.DateTimeUtc),
    open: Schema.Boolean,
  }),
  slots: ["guestForm"],
  queries: {
    guests: { query: ActiveGuestsQuery, args: ({ props: { user } }) => ({ userId: user.id }), restore: false },
  },
  model: Schema.Struct({
    leftOut: Schema.Array(GuestId),
    change: AsyncResult.Schema({ error: VisitError }),
    // Drawn while a change is saving, so the refetch doesn't flip the sheet before it closes.
    cancelling: Schema.Option(VisitAttendee),
  }),
  message: Message,
  events: VisitSheetEvents,
  restore: false,
});

const GuestPicker = Definition.fragment(
  (h, { guests, leftOut }: { readonly guests: readonly Guest[]; readonly leftOut: readonly GuestId[] }) =>
    h.div.class("visit-sheet__guests").attrs({ role: "group", "aria-label": "Who’s coming?" }).children(
      Array.map(guests, ({ id, name, photo }) =>
        Chip(h, {
          pressed: !Array.contains(leftOut, id),
          label: name,
          avatar: GuestAvatar(h, { name, photo, size: "sm" }),
          onPress: Message.GuestToggled({ id }),
        }).key(id),
      ),
    ),
);

const idle = { leftOut: [], change: AsyncResult.initial(), cancelling: Option.none() };

/** Joins the Event at one time, or cancels the User's Visit to it. */
export const VisitSheet = Definition.make({
  init: () => idle,
  onPropsChange: (props, previous) =>
    props.open && (!previous.open || !Equal.equals(props.startsAt, previous.startsAt))
      ? Message.SlotChanged()
      : undefined,
  update: {
    SlotChanged: () => idle,
    GuestToggled: ($, { id }) =>
      $.model.change.waiting
        ? $.model
        : $.evolve({
            leftOut: (leftOut) =>
              Array.contains(leftOut, id) ? Array.filter(leftOut, (other) => other !== id) : Array.append(leftOut, id),
            change: () => AsyncResult.initial(),
          }),
    JoinSubmitted: ($, { startsAt, guestIds }) =>
      $.model.change.waiting
        ? $.model
        : $.evolve({ change: () => AsyncResult.initial(true), cancelling: () => Option.none() }).run(
            CreateVisit.make({
              userId: $.props.user.id,
              location: $.props.location,
              startsAt,
              guestIds,
              now: $.props.now,
            }).pipe(
              settle(startsAt),
              Command.afterRefetch("10 seconds"),
            ),
          ),
    CancelPressed: ($, { startsAt, visit }) =>
      $.model.change.waiting
        ? $.model
        : $.evolve({ change: () => AsyncResult.initial(true), cancelling: () => Option.some(visit) }).run(
            CancelVisit.make({
              userId: $.props.user.id,
              visitId: visit.visitId,
              locationId: $.props.location.id,
              startsAt,
            }).pipe(
              settle(startsAt),
              Command.afterRefetch("10 seconds"),
            ),
          ),
    // The User may have closed the sheet, or opened it for another time, before an answer.
    ChangeSucceeded: ($, { startsAt }) =>
      isOpenAt($.props, startsAt) ? $.emit(VisitSheetEvents.Closed()) : $.model,
    ChangeFailed: ($, { startsAt, error }) =>
      isOpenAt($.props, startsAt)
        ? $.evolve({ change: () => AsyncResult.fail(error) })
        : $.model,
    SheetClosed: ($) => $.emit(VisitSheetEvents.Closed()),
  },
  view: (h, { leftOut, change, cancelling }) => {
    const { location: { title: park, timezone }, user, now, startsAt, open } = h.props;

    const ChangeError = AsyncResult.builder(change)
      .onError((error) => Feedback(h, errorMessage(error)))
      .orNull();

    const SheetAt = (startsAt: DateTime.Utc) => {
      const time = timeLabel(minuteOfDay(startsAt, timezone));
      const { label, date } = dayLabel(dayOf(startsAt, timezone), dayOf(now, timezone));
      const joining = { title: `Visit at ${time}`, description: `${label}, ${date} at ${park}` };

      const JoinButton = (guestIds: readonly GuestId[]) =>
        Button(h, {
          variant: "primary",
          size: "lg",
          block: true,
          label: "I’m going",
          loading: change.waiting,
          ...Array.match(guestIds, {
            onEmpty: () => ({ disabled: true }),
            onNonEmpty: (guestIds) => ({ onPress: Message.JoinSubmitted({ startsAt, guestIds }) }),
          }),
        });

      const visit = change.waiting
        ? cancelling
        : Option.flatMap(AsyncResult.value(h.props.events), (events) => visitBy(user.id, startsAt, events));

      const { title, description, content } = Option.match(visit, {
        onNone: () =>
          MatchQueryState(h.queries.guests, {
            onInitial: () => ({
              ...joining,
              content: [
                h.div.class("visit-sheet__pending skeleton").attrs({ role: "status", "aria-label": "Loading your dogs…" }),
                JoinButton([]),
              ],
            }),
            onFailure: () => ({
              ...joining,
              content: [Feedback(h, "We couldn’t load your dogs. Please refresh the page.")],
            }),
            onSuccess: Array.match({
              onEmpty: () => ({
                title: "Add a dog",
                description: `You need a dog to join at ${time}.\nOther people will see its name and photo.`,
                content: [h.slots.guestForm],
              }),
              onNonEmpty: (guests) => ({
                ...joining,
                content: [
                  GuestPicker(h, { guests, leftOut }),
                  JoinButton(Array.difference(Array.map(guests, ({ id }) => id), leftOut)),
                  ChangeError,
                ],
              }),
            }),
          }),
        onSome: (visit) => ({
          title: `You’re going at ${time}`,
          description: joining.description,
          content: [
            WhoList(h, Array.map(visit.guests, (guest) => ({ guest }))).class("visit-sheet__going"),
            Button(h, {
              size: "lg",
              block: true,
              label: "Cancel visit",
              loading: change.waiting,
              onPress: Message.CancelPressed({ startsAt, visit }),
            }).class("visit-sheet__cancel"),
            ChangeError,
          ],
        }),
      });

      return Sheet(
        h,
        { id: "visit", open, title, description, onClose: Message.SheetClosed() },
        h.div.class("visit-sheet").children(content),
      );
    };

    return h.div.style({ display: "contents" }).children(
      Option.match(startsAt, { onNone: () => null, onSome: SheetAt }),
    );
  },
}).pipe(
  Component.provide(
    Layer.mergeAll(CreateVisit.layer, CancelVisit.layer, ActiveGuestsQuery.layer),
  ),
);
