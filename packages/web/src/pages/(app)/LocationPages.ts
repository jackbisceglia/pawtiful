import { Array, Option, Schema, String as Str } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { GuestAvatar, type RowGuest } from "../../components/GuestAvatar.js";
import { LocationTile } from "../../components/LocationTile.js";
import { User } from "../../lib/auth/schema.js";
import { Routes } from "../../routes/index.js";
import { Button } from "../../ui/Button.js";
import { Icon } from "../../ui/Icon.js";
import { Input } from "../../ui/Input.js";
import { type EventPreview, Locations } from "./locations.js";
import { PageHead, Row } from "./Page.js";

const SearchField = <M>(
  h: Html.H<M>,
  options: {
    readonly id: string;
    readonly label: string;
    readonly placeholder: string;
    readonly query: string;
    readonly onQuery: (query: string) => M;
  },
) =>
  Input(h, {
    id: options.id,
    name: options.id,
    type: "search",
    "aria-label": options.label,
    placeholder: options.placeholder,
    autocomplete: "off",
  })
    .value(options.query)
    .on("input", ({ value }) => options.onQuery(value));

const NoResults = <M>(
  h: Html.H<M>,
  options: { readonly message: string; readonly onClear: M },
) =>
  h.div.class("card parks__empty").attr("role", "status").children(
    h.p.class("p muted").children(options.message),
    Button(h, { label: "Clear search", size: "sm", onPress: options.onClear }),
  );

type SearchOptions<M> = {
  readonly query: string;
  readonly onQuery: (query: string) => M;
};

const Message = UiSchema.TaggedEnum({ QueryChanged: { query: Schema.String } });
const onQuery = (query: string) => Message.QueryChanged({ query });

const Search = Schema.Struct({ query: Schema.String });

const LocationList = <M>(h: Html.H<M>, { query, onQuery }: SearchOptions<M>) => {
  const needle = Str.toLowerCase(Str.trim(query));
  const shown = Array.filter(
    Locations,
    (location) =>
      needle === "" ||
      Str.includes(Str.toLowerCase(location.name), needle) ||
      Str.includes(Str.toLowerCase(location.address), needle),
  );

  if (Locations.length === 0) {
    return h.main.class("page").children(
      PageHead(h, { title: "Parks" }),
      h.div.class("card parks__empty").children(h.p.class("p muted").children("There are no parks yet.")),
    );
  }

  return h.main.class("page").children(
    PageHead(h, { title: "Parks" }),
    SearchField(h, {
      id: "parks-search",
      label: "Search parks",
      placeholder: "Search by name or address",
      query,
      onQuery,
    }),
    shown.length === 0
      ? NoResults(h, {
          message: `No parks match “${Str.trim(query)}”.`,
          onClear: onQuery(""),
        })
      : h.ul.class("account-list account-list--grid").children(
          Array.map(shown, (location) =>
            h.li.key(location.id).children(
              Row(h, {
                href: Routes.Location.href({ params: { id: location.id } }),
                tile: LocationTile(h, location.art),
                title: location.name,
                meta: location.address,
              }),
            ),
          ),
        ),
  );
};

export const LocationsPage = Html.component({
  name: "LocationsPage",
  model: Search,
  message: Message,
}).make({
  init: () => ({ query: "" }),
  update: { QueryChanged: ($, { query }) => $.evolve({ query }) },
  view: (h, { query }) => LocationList(h, { query, onQuery }),
});

type ScheduleOptions<M> = SearchOptions<M> & { readonly id: string; readonly signedIn: boolean };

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

const Schedule = <M>(h: Html.H<M>, { id, signedIn, query, onQuery }: ScheduleOptions<M>) =>
  Option.match(
    Array.findFirst(Locations, (location) => location.id === id),
    {
      onNone: () =>
        h.main.class("page").children(
          PageHead(h, {
            title: "Park not found",
            meta: "We couldn’t find a park with that link.",
          }),
        ),
      onSome: (location) => {
        const needle = Str.toLowerCase(Str.trim(query));
        const events = Array.filter(
          location.events,
          (event) =>
            needle === "" ||
            Array.some(guestsOf(event), (guest) =>
              Str.includes(Str.toLowerCase(guest.name), needle),
            ),
        );

        return h.main.class("page").children(
          PageHead(h, {
            title: location.name,
            meta: `${location.day} · ${location.address}`,
          }),
          SearchField(h, {
            id: "park-guests-search",
            label: "Search by guest name",
            placeholder: "Search by guest name",
            query,
            onQuery,
          }),
          events.length === 0
            ? NoResults(h, {
                message: `No guests match “${Str.trim(query)}”.`,
                onClear: onQuery(""),
              })
            : h.ol.class("account-list").children(
                Array.map(events, (event) => EventRow(h, event, signedIn)),
              ),
        );
      },
    },
  );

export const LocationPage = Html.component({
  name: "LocationPage",
  props: Schema.Struct({ id: Schema.String, session: Schema.Option(User) }),
  model: Search,
  message: Message,
}).make({
  init: () => ({ query: "" }),
  update: { QueryChanged: ($, { query }) => $.evolve({ query }) },
  view: (h, { query }) =>
    Schedule(h, { id: h.props.id, signedIn: Option.isSome(h.props.session), query, onQuery }),
});
