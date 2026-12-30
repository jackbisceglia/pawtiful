import type { Guest } from "@pawtiful/core/modules/guests/contract/schema";
import { Array } from "effect";
import type { Html } from "effect/ui/html";

import type { ActiveGuestsResult } from "../../lib/guests/active.query.js";
import { LoadingAvatar } from "../../ui/Avatar.js";
import { Feedback } from "../../ui/Feedback.js";
import { GuestAvatar } from "../../ui/GuestAvatar.js";
import { MatchQueryState } from "../../ui/MatchQueryState.js";

const GuestRow = <M>(h: Html.H<M>, { id, name, photo }: Guest) =>
  h.li.class("card row").key(id).children(
    h.span.class("row__tile").attr("aria-hidden", "true").children(GuestAvatar(h, { name, photo })),
    h.span.class("row__body").children(h.span.class("row__title").children(name)),
  );

const NoGuests = <M>(h: Html.H<M>) =>
  h.div.class("card empty").children(h.p.class("p muted").children("You haven’t added a dog yet."));

const LoadingGuests = <M>(h: Html.H<M>) =>
  h.div.class("list").attr("role", "status").children(
    h.div.class("card row").children(
      h.span.class("row__tile").children(LoadingAvatar(h)),
      h.span.class("sr-only").children("Loading your dogs…"),
    ),
  );

export const GuestList = <M>(h: Html.H<M>, guests: ActiveGuestsResult) =>
  h.section.class("section").attr("aria-labelledby", "profile-dogs").children(
    h.h2.class("section__title").attr("id", "profile-dogs").children("My Dogs"),
    MatchQueryState(guests, {
      onInitial: () => LoadingGuests(h),
      onFailure: () => Feedback(h, "We couldn’t load your dogs. Please refresh the page."),
      onSuccess: Array.match({
        onEmpty: () => NoGuests(h),
        onNonEmpty: (guests) => h.ul.class("list").children(Array.map(guests, (guest) => GuestRow(h, guest))),
      }),
    }),
  );
