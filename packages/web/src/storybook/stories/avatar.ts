import {
  type AvatarSize,
  AvatarStack,
  EmptyAvatar,
  GuestAvatar,
  initials,
  LoadingAvatar,
} from "../../ui/Avatar.js";
import { Button } from "../../ui/Button.js";
import { Hero, Section, Specimen } from "../docs.js";
import { guestIds, guests, someGuests, worstCase } from "../fixtures.js";
import { type H, Message, type Model } from "../model.js";

const sizes: readonly AvatarSize[] = ["xs", "sm", "md", "lg", "xl"];

export const avatarStory = (h: H, model: Model) => [
  Hero(h, {
    eyebrow: "Component",
    title: "Avatar & stack",
    lead: "Guests always have photos in the product. Until real ones exist, these are drawn: eight coats and three ear shapes. If a photo is missing, the avatar falls back to grapheme-aware initials in the same box.",
  }),
  Section(
    h,
    { title: "Sizes", description: "24 · 32 · 40 · 56 · 80. The wrapper sets the size, so the fallback takes exactly the same space." },
    Specimen(
      h,
      { layout: "row" },
      sizes.map((size) =>
        h.div
          .key(size)
          .style({ display: "grid", gap: "8px", justifyItems: "center" })
          .children(GuestAvatar(h, { ...guests.birdie, size }), h.code.children(`.avatar--${size}`)),
      ),
    ),
  ),
  Section(
    h,
    { title: "Guests" },
    Specimen(
      h,
      { layout: "row" },
      guestIds.map((id) =>
        h.div
          .key(id)
          .style({ display: "grid", gap: "6px", justifyItems: "center", width: "64px" })
          .children(GuestAvatar(h, { ...guests[id], size: "lg" }), h.span.class("caption").children(guests[id].name)),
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
        .children(GuestAvatar(h, { ...worstCase.hyphenated, size: "lg" }), h.span.class("caption").children("Missing photo: “Zoë-Mae”")),
      h.div
        .style({ display: "grid", gap: "8px", justifyItems: "center", maxWidth: "140px", textAlign: "center" })
        .children(
          GuestAvatar(h, { ...worstCase.longGuest, size: "lg" }),
          h.span.class("caption").children(`Skips the suffix: “${worstCase.longGuest.name}” → ${initials(worstCase.longGuest.name)}`),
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
      title: "Stack",
      description: "Up to four faces; past that, three faces and a “+N” count. Each face has a 2px ring in the surface colour, and the first face sits on top, so your own dog leads when you join.",
    },
    Specimen(
      h,
      { layout: "stack" },
      ([[1, "sm"], [2, "sm"], [4, "sm"], [5, "sm"], [27, "sm"], [5, "md"], [3, "xs"], [120, "md"]] as const).map(([count, size]) =>
        h.div
          .class("row")
          .key(`${String(count)}-${size}`)
          .children(
            h.span.style({ width: "200px" }).children(AvatarStack(h, { guests: someGuests(count), size })),
            h.span.class("caption").children(`${String(count)} ${count === 1 ? "Guest" : "Guests"} · ${size}`),
          ),
      ),
    ),
  ),
  Section(
    h,
    { title: "Joining a stack", description: "A new face scales in from 0.6 (never from 0) over 260ms with ease-out. With reduced motion it only fades." },
    Specimen(
      h,
      { layout: "row" },
      AvatarStack(h, {
        size: "md",
        guests: model.williamJoined
          ? [{ ...guests.william, entering: true }, guests.birdie, guests.mochi]
          : [guests.birdie, guests.mochi],
      }),
      Button(h, {
        variant: "pill",
        size: "sm",
        label: model.williamJoined ? "Remove William" : "Add William",
        onPress: Message.ToggledStackGuest(),
      }),
    ),
  ),
];
