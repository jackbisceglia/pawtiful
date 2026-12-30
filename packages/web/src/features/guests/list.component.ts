import type { Guest } from "@pawtiful/core/modules/guests/contract/schema";
import { Array } from "effect";
import type { Html } from "effect/ui/html";

import { GuestAvatar } from "../../ui/GuestAvatar.js";

const GuestRow = <M>(h: Html.H<M>, { id, name, photo }: Guest) =>
  h.li.class("card row").key(id).children(
    h.span.class("row__tile").attr("aria-hidden", "true").children(GuestAvatar(h, { name, photo })),
    h.span.class("row__body").children(h.span.class("row__title").children(name)),
  );

const NoGuests = <M>(h: Html.H<M>) =>
  h.div.class("card empty").children(h.p.class("p muted").children("You haven’t added a dog yet."));

export const GuestList = <M>(h: Html.H<M>, guests: readonly Guest[]) =>
  h.section.class("section").attr("aria-labelledby", "profile-dogs").children(
    h.h2.class("section__title").attr("id", "profile-dogs").children("My Dogs"),
    Array.match(guests, {
      onEmpty: () => NoGuests(h),
      onNonEmpty: (guests) => h.ul.class("list").children(Array.map(guests, (guest) => GuestRow(h, guest))),
    }),
  );
