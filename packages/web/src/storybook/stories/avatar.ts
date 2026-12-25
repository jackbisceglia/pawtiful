import { Array, Boolean, Predicate } from "effect";

import { AvatarRow, GuestAvatar } from "../../lib/guests/avatar.component.js";
import { type AvatarSize, EmptyAvatar, initials, LoadingAvatar } from "../../ui/Avatar.js";
import { Button } from "../../ui/Button.js";
import { Hero, Section, Specimen } from "../docs.js";
import { guestIds, Guests, someGuests, WorstCase } from "../fixtures.js";
import { type H, Message, type Model } from "../model.js";

const Sizes: readonly AvatarSize[] = ["xs", "sm", "md", "lg", "xl"];
const newcomer = Guests.william;
const regulars = [Guests.birdie, Guests.mochi];
const RowExamples = [
  [1, "md", false],
  [4, "md", false],
  [5, "md", false],
  [6, "md", false],
  [27, "md", false],
  [6, "md", true],
  [5, "sm", false],
] as const;

export const AvatarStory = (h: H, model: Model) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Avatar & row",
    lead: "Dogs are rounded-square tiles, lifted like tiny chips: a hairline ring, a tight drop and a highlight drawn over the picture. Guests will have photos; until then these are drawn (eight coats, three ear shapes). A missing photo falls back to initials in the same box.",
  }),
  Section(
    h,
    { title: "Sizes", description: "22 · 28 · 34 (a slot row) · 48 · 72. The wrapper sets the size, so the fallback takes exactly the same space." },
    Specimen(
      h,
      { layout: "row" },
      Array.map(Sizes, (size) =>
        h.div
          .key(size)
          .style({ display: "grid", gap: "8px", justifyItems: "center" })
          .children(GuestAvatar(h, { ...Guests.birdie, size }), h.code.children(`.avatar--${size}`)),
      ),
    ),
  ),
  Section(
    h,
    { title: "Guests" },
    Specimen(
      h,
      { layout: "row" },
      Array.map(guestIds, (id) =>
        h.div
          .key(id)
          .style({ display: "grid", gap: "6px", justifyItems: "center", width: "64px" })
          .children(GuestAvatar(h, { ...Guests[id], size: "lg" }), h.span.class("caption").children(Guests[id].name)),
      ),
    ),
  ),
  Section(
    h,
    { title: "Fallbacks" },
    Specimen(
      h,
      { layout: "row" },
      h.div
        .style({ display: "grid", gap: "8px", justifyItems: "center", maxWidth: "140px", textAlign: "center" })
        .children(GuestAvatar(h, { ...WorstCase.hyphenated, size: "lg" }), h.span.class("caption").children("Missing photo: “Zoë-Mae”")),
      h.div
        .style({ display: "grid", gap: "8px", justifyItems: "center", maxWidth: "140px", textAlign: "center" })
        .children(
          GuestAvatar(h, { ...WorstCase.longGuest, size: "lg" }),
          h.span.class("caption").children(`Skips the suffix: “${WorstCase.longGuest.name}” → ${initials(WorstCase.longGuest.name)}`),
        ),
      h.div
        .style({ display: "grid", gap: "8px", justifyItems: "center", maxWidth: "140px", textAlign: "center" })
        .children(EmptyAvatar(h, "lg"), h.span.class("caption").children("Empty: add a Guest")),
      h.div
        .style({ display: "grid", gap: "8px", justifyItems: "center", maxWidth: "140px", textAlign: "center" })
        .children(LoadingAvatar(h, "lg"), h.span.class("caption").children("Loading")),
    ),
  ),
  Section(
    h,
    {
      title: "Row",
      description: "Tiles side by side with a 6px gap, never overlapping, so every dog is recognisable. Up to five dogs, then one “+N” tile for the rest: six tiles always fit a phone-width row. Muted is the past: tiles lie flat and grey.",
    },
    Specimen(
      h,
      { layout: "stack" },
      Array.map(RowExamples, ([count, size, muted]) =>
        h.div
          .class("row")
          .key(`${String(count)}-${size}-${String(muted)}`)
          .children(
            h.span.style({ width: "400px" }).children(AvatarRow(h, { guests: someGuests(count), size, muted })),
            h.span.class("caption").children(
              Array.join(
                Array.filter(
                  [
                    Boolean.match(count === 1, { onTrue: () => "1 Guest", onFalse: () => `${String(count)} Guests` }),
                    size,
                    muted && "muted",
                  ],
                  Predicate.isString,
                ),
                " · ",
              ),
            ),
          ),
      ),
    ),
  ),
  Section(
    h,
    { title: "Joining a row", description: "Your dog leads the row and settles in from 2px below over 180ms, ease-out. With reduced motion it only fades." },
    Specimen(
      h,
      { layout: "row" },
      AvatarRow(h, {
        size: "md",
        guests: Boolean.match(model.newcomerJoined, {
          onTrue: () => [{ ...newcomer, entering: true }, ...regulars],
          onFalse: () => regulars,
        }),
      }),
      Button(h, {
        size: "sm",
        label: Boolean.match(model.newcomerJoined, {
          onTrue: () => `Remove ${newcomer.name}`,
          onFalse: () => `Add ${newcomer.name}`,
        }),
        onPress: Message.ToggledNewcomer(),
      }),
    ),
  ),
];
