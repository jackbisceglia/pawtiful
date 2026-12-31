import { type Guest, MAX_ACTIVE_GUESTS_PER_USER } from "@pawtiful/core/modules/guests/contract/schema";
import { Array, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { Html } from "effect/ui/html";

import type { ActiveGuestsResult } from "../../lib/guests/active.query.js";
import { LoadingAvatar } from "../../ui/Avatar.js";
import { Button } from "../../ui/Button.js";
import { Feedback } from "../../ui/Feedback.js";
import { GuestAvatar } from "../../ui/GuestAvatar.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";

type EditOptions<M> = {
  readonly sheetId: string;
  readonly lastEdited: Option.Option<Guest>;
  readonly onPress: (guest: Guest) => M;
};

const GuestRow = <M>(h: Html.H<M>, guest: Guest, edit: EditOptions<M>) => {
  const { id, name, photo } = guest;
  const returnsFocus = Option.exists(edit.lastEdited, (edited) => edited.id === id);

  return h.li.class("card row").key(id).children(
    h.span.class("row__tile").attr("aria-hidden", "true").children(GuestAvatar(h, { name, photo })),
    h.span.class("row__body").children(h.span.class("row__title").children(name)),
    Button(h, { size: "sm", label: "Edit", ariaLabel: `Edit ${name}`, onPress: edit.onPress(guest) }).attrs({
      "aria-haspopup": "dialog",
      "data-final-focus": returnsFocus ? edit.sheetId : undefined,
    }),
  );
};

const LoadingGuests = <M>(h: Html.H<M>) =>
  h.div.class("list guest-list").attr("role", "status").children(
    h.div.class("card row").children(
      h.span.class("row__tile").children(LoadingAvatar(h)),
      h.span.class("skeleton").style({ width: "5rem", height: "1rem" }),
      h.span.class("sr-only").children("Loading your dogs…"),
    ),
  );

type GuestListOptions<M> = {
  readonly guests: ActiveGuestsResult;
  readonly sheetId: string;
  readonly onAdd: M;
  readonly edit: EditOptions<M>;
};

export const GuestList = <M>(h: Html.H<M>, { guests, sheetId, onAdd, edit }: GuestListOptions<M>) => {
  const hasRoom = Option.exists(AsyncResult.value(guests), ({ length }) => length < MAX_ACTIVE_GUESTS_PER_USER);
  // An archived Guest has no card left to take the focus back.
  const lastEditedIsGone = Option.exists(Option.all([edit.lastEdited, AsyncResult.value(guests)]), ([edited, guests]) =>
    !Array.some(guests, ({ id }) => id === edited.id),
  );
  const AddGuest = (disabled: boolean) =>
    Button(h, { size: "sm", icon: "plus", label: "Add a dog", disabled, onPress: onAdd }).attr("aria-haspopup", "dialog");

  return h.section.class("section").attr("aria-labelledby", "profile-dogs").children(
    h.div.class("section__head").children(
      h.h2.class("section__title").attrs({
        id: "profile-dogs",
        tabindex: "-1",
        "data-final-focus": lastEditedIsGone ? edit.sheetId : undefined,
      }).children("My Dogs"),
      AddGuest(!hasRoom).attr("data-final-focus", sheetId),
    ),
    MatchQueryState(guests, {
      onInitial: () => LoadingGuests(h),
      onFailure: () => Feedback(h, "We couldn’t load your dogs. Please refresh the page."),
      onSuccess: Array.match({
        onEmpty: () =>
          h.div.class("card empty empty--action").children(
            h.p.class("p muted").children("You don’t have a dog here yet."),
            AddGuest(false),
          ),
        onNonEmpty: (guests) => h.ul.class("list guest-list").children(Array.map(guests, (guest) => GuestRow(h, guest, edit))),
      }),
    }),
  );
};
