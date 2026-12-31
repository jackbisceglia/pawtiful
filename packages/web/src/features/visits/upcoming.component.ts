import type { VisitWithEvent } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, Boolean, DateTime, Match, Number, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import type { ActiveGuestsResult } from "../../lib/guests/active.query.js";
import { dayOf, minuteOfDay } from "../../lib/visits/day.js";
import type { UpcomingVisitsResult } from "../../lib/visits/upcoming.query.js";
import { Routes } from "../../routes/index.js";
import { Avatar } from "../../ui/Avatar.js";
import { Feedback } from "../../ui/Feedback.js";
import { GuestAvatar } from "../../ui/GuestAvatar.js";
import { Icon } from "../../ui/Icon.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";
import { Row } from "../../ui/Row.js";
import { Skeleton } from "../../ui/Skeleton.js";
import { countLabel, timeLabel } from "../../ui/Slot.js";
import runningDog from "./running-dog.png";

const nameFormatter = new Intl.ListFormat("en-US");

const formatGuestList = (knownNames: readonly string[], guestCount: number) =>
  Match.value(Array.length(knownNames)).pipe(
    Match.when(0, () => countLabel(guestCount)),
    Match.when(guestCount, () => nameFormatter.format(knownNames)),
    Match.orElse((knownNameCount) => {
      const missingNameCount = Number.subtract(guestCount, knownNameCount);
      return nameFormatter.format(Array.append(knownNames, `${String(missingNameCount)} more`));
    }),
  );

const summarizeVisitGuests = (guestIds: VisitWithEvent["guestIds"], activeGuestsResult: ActiveGuestsResult) => {
  const activeGuests = Option.getOrElse(AsyncResult.value(activeGuestsResult), () => []);
  const attendingGuests = Array.filter(activeGuests, ({ id }) => Array.contains(guestIds, id));
  const guestCount = Array.length(guestIds);
  const guestListText = formatGuestList(Array.map(attendingGuests, ({ name }) => name), guestCount);

  return {
    firstGuest: Array.head(attendingGuests),
    additionalGuestCount: Number.decrement(guestCount),
    guestListText,
    description: Boolean.match(guestCount === 1, {
      onTrue: () => `${guestListText} is going`,
      onFalse: () => `${guestListText} are going`,
    }),
  };
};

const GuestTile = <M>(h: Html.H<M>, summary: ReturnType<typeof summarizeVisitGuests>) =>
  h.span.class("upcoming__guests").attr("title", summary.guestListText).children(
    Option.match(summary.firstGuest, {
      onNone: () => Avatar(h, { child: Icon(h, "paw") }),
      onSome: (guest) => GuestAvatar(h, guest),
    }),
    Boolean.match(summary.additionalGuestCount > 0, {
      onTrue: () => h.span.class("upcoming__more").children(`+${String(summary.additionalGuestCount)}`),
      onFalse: () => undefined,
    }),
  );

const VisitRow = <M>(h: Html.H<M>, { id, guestIds, event: { location, startsAt } }: VisitWithEvent, activeGuestsResult: ActiveGuestsResult) => {
  const { timezone } = location;
  const day = dayOf(startsAt, timezone);

  const summary = summarizeVisitGuests(guestIds, activeGuestsResult);

  return h.li.key(id).children(
    Row(h, {
      href: Routes.Location.href({ params: { id: location.id }, search: { day } }),
      tile: GuestTile(h, summary),
      title: location.title,
      meta: DateTime.formatUtc(DateTime.makeUnsafe(day), { locale: "en-US", weekday: "long", month: "short", day: "numeric" }),
      trailing: timeLabel(minuteOfDay(startsAt, timezone)),
      description: summary.description,
    }),
  );
};

const NoVisits = <M>(h: Html.H<M>) =>
  h.div.class("card empty no-visits").children(
    h.div.class("no-visits__scene").children(
      h.div.class("no-visits__track").attr("aria-hidden", "true").children(
        h.div.class("no-visits__dog").children(h.img.class("no-visits__stride").attrs({ src: runningDog, alt: "" })),
      ),
      h.div.class("no-visits__text row__body").children(
        h.p.class("row__title").children("No visits coming up"),
        h.p.class("no-visits__detail row__meta").children("When you plan one, you’ll find its park, day and time here."),
      ),
    ),
  );

export const UpcomingVisits = <M>(h: Html.H<M>, result: UpcomingVisitsResult, activeGuestsResult: ActiveGuestsResult) =>
  h.section
    .class("section upcoming")
    .attr("aria-labelledby", "home-upcoming")
    .children(
      h.h2.class("section__title").attr("id", "home-upcoming").children("Upcoming"),
      AsyncResult.builder(result)
        .onErrorTag("Unauthorized", () => Feedback(h, "Sign in again to see your visits."))
        .orElse(() => MatchQueryState(result, {
          onInitial: () => Skeleton(h, "Loading upcoming visits…"),
          onFailure: () => Feedback(h, "We couldn’t load your visits. Please refresh the page."),
          onSuccess: (value) =>
            Array.match(value, {
              onEmpty: () => NoVisits(h),
              onNonEmpty: (visits) => h.ul.class("list").children(Array.map(visits, (visit) => VisitRow(h, visit, activeGuestsResult))),
            }),
        })),
    );
