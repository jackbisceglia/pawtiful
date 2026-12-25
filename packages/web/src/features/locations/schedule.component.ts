import { Array } from "effect";
import type { Html } from "effect/ui/html";

import type { EventPreview } from "../../lib/locations/preview.js";
import { GuestAvatar, type RowGuest } from "../../ui/GuestAvatar.js";
import { Icon } from "../../ui/Icon.js";
import { matches, NoResults, type Search, SearchField } from "../../ui/Search.js";

const guestsOf = ({ yourGuest, otherGuests }: EventPreview): readonly RowGuest[] =>
  yourGuest === undefined ? otherGuests : [yourGuest, ...otherGuests];

const Guest = <M>(h: Html.H<M>, guest: RowGuest, yours: boolean) =>
  h.li.class("parks__guest", yours && "parks__guest--yours").key(guest.id).children(
    h.span
      .class("parks__guest-avatar")
      .attr("aria-hidden", "true")
      .children(GuestAvatar(h, { ...guest, size: "sm" })),
    h.span.class("parks__guest-name").children(guest.name),
  );

const EventRow = <M>(h: Html.H<M>, event: EventPreview, signedIn: boolean) => {
  const yours = signedIn ? event.yourGuest : undefined;

  return h.li
    .class("card parks__visit")
    .key(event.time)
    .children(
      h.div.class("parks__visit-head").children(
        h.p.class("row__title").children(event.time),
        yours !== undefined &&
          h.span.class("parks__going").children(Icon(h, "check"), "You’re going"),
      ),
      h.ul.class("parks__guests").children(
        Array.map(guestsOf(event), (guest) =>
          Guest(h, guest, yours?.id === guest.id),
        ),
      ),
    );
};

type ScheduleOptions<M> = Search<M> & {
  readonly events: readonly EventPreview[];
  readonly signedIn: boolean;
};

export const Schedule = <M>(h: Html.H<M>, { events, signedIn, query, onQuery, onClear }: ScheduleOptions<M>) => {
  if (events.length === 0) {
    return h.div.class("card empty").children(h.p.class("p muted").children("No visits planned yet."));
  }

  const shown = Array.filter(events, (event) => matches(query, Array.map(guestsOf(event), ({ name }) => name)));

  return [
    SearchField(h, {
      id: "park-guests-search",
      label: "Search by guest name",
      placeholder: "Search by guest name",
      query,
      onQuery,
    }),
    shown.length === 0
      ? NoResults(h, { things: "guests", query, onClear })
      : h.ol.class("list").children(Array.map(shown, (event) => EventRow(h, event, signedIn))),
  ];
};
