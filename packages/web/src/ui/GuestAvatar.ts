import { Array, Match, Number, Option } from "effect";
import type { Html } from "effect/ui/html";

import { Avatar, avatarClass, type AvatarLook, type AvatarSize } from "./Avatar.js";

type CoatColors = {
  readonly coat: string;
  readonly ear: string;
  readonly muzzle: string;
  readonly bg: string;
  readonly brows?: string;
  readonly patch?: string;
};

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
    // Draw perked ears first so the head hides their bases.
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

export type GuestAvatarOptions = AvatarLook & {
  readonly name: string;
  readonly photo?: string | undefined;
  readonly portrait?: Portrait | undefined;
};

export const GuestAvatar = <M>(h: Html.H<M>, { name, photo, portrait, ...look }: GuestAvatarOptions) =>
  Option.match(Option.fromUndefinedOr(portrait), {
    onNone: () => Avatar(h, { ...look, name, src: photo }),
    onSome: (portrait) => Avatar(h, { ...look, child: Portrait(h, name, portrait) }),
  });

export type RowGuest = Omit<GuestAvatarOptions, "size" | "flat"> & { readonly id: string };

export type AvatarRowOptions = {
  readonly guests: readonly RowGuest[];
  readonly size?: AvatarSize | undefined;
  readonly max?: number | undefined;
  /** How many fit on a wide screen. */
  readonly wideMax?: number | undefined;
  readonly muted?: boolean | undefined;
};

export const AVATAR_ROW_MAX = 5;

/** AvatarRow without its wrapper. */
export const AvatarTiles = <M>(h: Html.H<M>, { max = AVATAR_ROW_MAX, wideMax = max, ...options }: AvatarRowOptions) => {
  const narrow = Number.max(1, max);
  const wide = Number.max(narrow, wideMax);
  const More = (shown: number, on?: "avatar--narrow" | "avatar--wide") =>
    options.guests.length > shown &&
    h.span
      .class(avatarClass(options.size), "avatar--more", options.muted === true && "avatar--flat", on)
      .key(on ?? "more")
      .attr("aria-hidden", "true")
      .children(`+${String(options.guests.length - shown)}`);

  return [
    ...Array.map(Array.take(options.guests, wide), (guest, i) =>
      GuestAvatar(h, { ...guest, size: options.size, flat: options.muted })
        .class(i >= narrow && "avatar--wide")
        .key(guest.id),
    ),
    ...(wide > narrow ? [More(narrow, "avatar--narrow"), More(wide, "avatar--wide")] : [More(narrow)]),
  ];
};

/** A row of Guest avatars in the caller's order. Past `max`, the rest become one "+N" tile. */
export const AvatarRow = <M>(h: Html.H<M>, options: AvatarRowOptions) =>
  h.span
    .class("avatar-row", options.muted === true && "avatar-row--muted")
    .attrs(
      Array.match(options.guests, {
        onEmpty: () => ({}),
        onNonEmpty: (guests) => ({
          role: "img" as const,
          "aria-label": Array.join(Array.map(guests, (guest) => guest.name), ", "),
        }),
      }),
    )
    .children(...AvatarTiles(h, options));
