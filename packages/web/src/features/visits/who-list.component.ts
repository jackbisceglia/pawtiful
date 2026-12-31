import { Array, Match } from "effect";
import type { Html } from "effect/ui/html";

import { GuestAvatar, type RowGuest } from "../../ui/GuestAvatar.js";

/** Who a viewer sees a Guest with. */
export type GuestUser =
  | { readonly kind: "you" }
  | { readonly kind: "friend"; readonly name: string }
  | { readonly kind: "other"; readonly name: string }
  | { readonly kind: "hidden" };

export type WhoEntry = {
  readonly guest: RowGuest;
  readonly user?: GuestUser | undefined;
};

const UserLine = <M>(h: Html.H<M>, user: GuestUser) =>
  Match.value(user).pipe(
    Match.discriminatorsExhaustive("kind")({
      you: () => h.span.class("who-list__user who-list__user--friend").children("Yours"),
      friend: ({ name }) => h.span.class("who-list__user who-list__user--friend").children(name),
      other: ({ name }) => h.span.class("who-list__user").children(name),
      hidden: () => h.span.class("who-list__user who-list__user--hidden").children("Owner hidden"),
    }),
  );

export const WhoList = <M>(h: Html.H<M>, entries: readonly WhoEntry[]) =>
  h.ul.class("who-list").children(
    Array.map(entries, (entry) =>
      h.li
        .class("who-list__item")
        .key(entry.guest.id)
        .children(
          GuestAvatar(h, { ...entry.guest, size: "md" }),
          h.div.children(h.b.class("who-list__name").children(entry.guest.name), entry.user !== undefined && UserLine(h, entry.user)),
        ),
    ),
  );
