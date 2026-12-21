import { Array, Match, Option, String as Str } from "effect";
import type { Html } from "effect/ui/html";

import { Icon } from "./Icon.js";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

type CoatColors = {
  readonly coat: string;
  readonly ear: string;
  readonly muzzle: string;
  readonly bg: string;
  readonly brows?: string;
  readonly patch?: string;
};

/** Placeholder portrait colours by coat, until Guests have photos. */
const Coats = {
  golden: { coat: "#DDA75E", ear: "#B9813D", muzzle: "#F5DDB4", bg: "#FBEAD0" },
  black: { coat: "#2F2B28", ear: "#1E1B19", muzzle: "#6B5E52", bg: "#DDE6DA", brows: "#B98A5E" },
  chocolate: { coat: "#7C4B2F", ear: "#5C3620", muzzle: "#BE8C68", bg: "#F3E1D3" },
  cream: { coat: "#F2E4C8", ear: "#D8BF96", muzzle: "#FFF9EE", bg: "#DCEDE2" },
  grey: { coat: "#A3A8AD", ear: "#73797F", muzzle: "#DCDFE2", bg: "#E0E8F1" },
  red: { coat: "#C4703F", ear: "#9E5129", muzzle: "#F2CBA9", bg: "#FBE1D3" },
  spotted: { coat: "#FBF8F3", ear: "#3A332E", muzzle: "#FFFFFF", bg: "#EDE4F1", patch: "#3A332E" },
  brindle: { coat: "#8E6A4A", ear: "#5E4430", muzzle: "#D9B996", bg: "#EFE6CF" },
} satisfies Record<string, CoatColors>;

export type Coat = keyof typeof Coats;
export type Ears = "flop" | "perk" | "fold";
export type Portrait = {
  readonly coat: Coat;
  readonly ears: Ears;
};

const INK = "#1B1A18";

const Portrait = <M>(h: Html.H<M>, name: string, portrait: Portrait) => {
  const c: CoatColors = Coats[portrait.coat];
  const head = h.ellipse.attrs({ cx: "20", cy: "22.5", rx: "11", ry: "10.4", fill: c.coat });
  const headAndEars = Match.value(portrait.ears).pipe(
    // Perked ears stand behind the head; the others drape over it.
    Match.when("perk", () => [
      h.path.attrs({
        d: "M9.2 18.5L10.6 7.2c.2-1.2 1.4-1.6 2.2-.8l5.6 6.3z",
        fill: c.ear,
        stroke: c.ear,
        "stroke-width": "1.6",
        "stroke-linejoin": "round",
      }),
      h.path.attrs({
        d: "M30.8 18.5L29.4 7.2c-.2-1.2-1.4-1.6-2.2-.8l-5.6 6.3z",
        fill: c.ear,
        stroke: c.ear,
        "stroke-width": "1.6",
        "stroke-linejoin": "round",
      }),
      head,
    ]),
    Match.when("flop", () => [
      head,
      h.ellipse.attrs({ cx: "10.2", cy: "21", rx: "4.4", ry: "8.6", transform: "rotate(16 10.2 21)", fill: c.ear }),
      h.ellipse.attrs({ cx: "29.8", cy: "21", rx: "4.4", ry: "8.6", transform: "rotate(-16 29.8 21)", fill: c.ear }),
    ]),
    Match.when("fold", () => [
      head,
      h.path.attrs({ d: "M9.5 17c-.4-3.6 1-6.6 3.8-7.4 1.6-.4 3 .6 3.4 2.1L13 16.8c-1 1.2-2.8 1.4-3.5.2z", fill: c.ear }),
      h.path.attrs({ d: "M30.5 17c.4-3.6-1-6.6-3.8-7.4-1.6-.4-3 .6-3.4 2.1l3.7 5.1c1 1.2 2.8 1.4 3.5.2z", fill: c.ear }),
    ]),
    Match.exhaustive,
  );
  const patch = Option.map(Option.fromUndefinedOr(c.patch), (fill) =>
    h.ellipse.attrs({ cx: "15.4", cy: "20", rx: "4.2", ry: "3.8", fill }),
  );
  const brows = Option.map(Option.fromUndefinedOr(c.brows), (fill) => [
    h.circle.attrs({ cx: "15.6", cy: "17.6", r: "1.1", fill }),
    h.circle.attrs({ cx: "24.4", cy: "17.6", r: "1.1", fill }),
  ]);
  const face = [
    h.ellipse.attrs({ cx: "20", cy: "27.4", rx: "6.4", ry: "4.9", fill: c.muzzle }),
    h.circle.attrs({ cx: "15.8", cy: "21", r: "1.55", fill: INK }),
    h.circle.attrs({ cx: "24.2", cy: "21", r: "1.55", fill: INK }),
    h.circle.attrs({ cx: "16.3", cy: "20.5", r: ".5", fill: "#fff" }),
    h.circle.attrs({ cx: "24.7", cy: "20.5", r: ".5", fill: "#fff" }),
    h.path.attrs({ d: "M17.5 24.9c1.5-.9 3.5-.9 5 0 .2 1.4-1 2.5-2.5 2.6-1.5-.1-2.7-1.2-2.5-2.6z", fill: INK }),
    h.path.attrs({
      d: "M20 27.4v1.1M18.2 28.8c1 .8 2.6.8 3.6 0",
      stroke: INK,
      "stroke-width": ".9",
      fill: "none",
      "stroke-linecap": "round",
      opacity: ".55",
    }),
  ];
  return h.svg
    .attrs({ viewBox: "0 0 40 40", width: "40", height: "40", role: "img", "aria-label": name })
    .children(
      h.rect.attrs({ width: "40", height: "40", fill: c.bg }),
      ...headAndEars,
      Option.getOrUndefined(patch),
      ...Option.getOrElse(brows, () => []),
      ...face,
    );
};

/** Initials from grapheme clusters, splitting on hyphens and skipping suffixes ("Jr", "III"). */
export const initials = (name: string): string => {
  const words = Array.filter(
    Str.split(Str.trim(name), /[\s-]+/),
    (word) => Str.isNonEmpty(word) && !/^(jr|sr|ii|iii|iv)\.?$/i.test(word),
  );
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const first = (word: string) =>
    Option.match(Option.fromUndefinedOr(segmenter.segment(word)[Symbol.iterator]().next().value), {
      onNone: () => "",
      onSome: (grapheme) => grapheme.segment,
    });
  const ends = Array.getSomes([Array.head(words), Array.last(Array.drop(words, 1))]);

  return Array.match(ends, {
    onEmpty: () => "?",
    onNonEmpty: (ends) => Str.toUpperCase(Array.join(Array.map(ends, first), "")),
  });
};

const avatarClass = (size: AvatarSize | undefined) => `avatar avatar--${size ?? "md"}`;

export type GuestAvatarOptions = {
  readonly name: string;
  /** The drawn dog; initials when absent. */
  readonly portrait?: Portrait | undefined;
  readonly size?: AvatarSize | undefined;
  /** Animates the tile in, for a dog that just joined a row. */
  readonly entering?: boolean | undefined;
  /** Drops the lift, for a past slot. */
  readonly flat?: boolean | undefined;
};

/** A Guest's tile. Same box with or without a photo. */
export const GuestAvatar = <M>(h: Html.H<M>, options: GuestAvatarOptions) => {
  const tile = h.span.class(
    avatarClass(options.size),
    options.flat === true && "avatar--flat",
    options.entering === true && "is-entering",
  );
  return Option.match(Option.fromUndefinedOr(options.portrait), {
    onNone: () =>
      tile
        .class("avatar--initials")
        .attrs({ role: "img", "aria-label": options.name })
        .children(initials(options.name)),
    onSome: (portrait) => tile.children(Portrait(h, options.name, portrait)),
  });
};

/** An empty slot: "add a Guest". */
export const EmptyAvatar = <M>(h: Html.H<M>, size?: AvatarSize) =>
  h.span.class(avatarClass(size), "avatar--empty").children(Icon(h, "plus"));

/** A placeholder tile while a photo loads. */
export const LoadingAvatar = <M>(h: Html.H<M>, size?: AvatarSize) =>
  h.span
    .class(avatarClass(size))
    .attr("aria-hidden", "true")
    .children(h.span.class("skeleton").style({ width: "100%", height: "100%", borderRadius: "inherit" }));

/** A Guest in a row: `id` keys its tile, so joining doesn't rebuild the others. */
export type RowGuest = Omit<GuestAvatarOptions, "size" | "flat"> & { readonly id: string };

export type AvatarRowOptions = {
  readonly guests: readonly RowGuest[];
  readonly size?: AvatarSize | undefined;
  /** Dogs shown (default 5); any more become one "+N" tile after them. */
  readonly max?: number | undefined;
  /** Past: tiles lie flat and the row is greyed. */
  readonly muted?: boolean | undefined;
};

/** Dogs a row shows before "+N". */
export const AVATAR_ROW_MAX = 5;

/** The tiles and the "+N" tile, for a row that already has a wrapper. */
export const AvatarTiles = <M>(h: Html.H<M>, options: AvatarRowOptions) => {
  const max = Math.max(1, options.max ?? AVATAR_ROW_MAX);
  const shown = Array.take(options.guests, max);
  const extra = options.guests.length - shown.length;

  return [
    ...Array.map(shown, (guest) => GuestAvatar(h, { ...guest, size: options.size, flat: options.muted }).key(guest.id)),
    extra > 0 &&
      h.span
        .class(avatarClass(options.size), "avatar--more", options.muted === true && "avatar--flat")
        .key("more")
        .attr("aria-hidden", "true")
        .children(`+${String(extra)}`),
  ];
};

/** Dogs side by side, never overlapping, up to `max` then one "+N" tile. Keeps the caller's order. */
export const AvatarRow = <M>(h: Html.H<M>, options: AvatarRowOptions) =>
  h.span
    .class("avatar-row", options.muted === true && "avatar-row--muted")
    .attrs({ role: "img", "aria-label": Array.join(Array.map(options.guests, (guest) => guest.name), ", ") })
    .children(...AvatarTiles(h, options));
