import type { Html } from "effect/ui/html";

import { Icon } from "./Icon.js";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

// Placeholder Guest portraits from Paw.dogAvatar in tools/design-system.
const COATS = {
  golden: { coat: "#DDA75E", ear: "#B9813D", muzzle: "#F5DDB4", bg: "#FBEAD0" },
  black: { coat: "#2F2B28", ear: "#1E1B19", muzzle: "#6B5E52", bg: "#DDE6DA", brows: "#B98A5E" },
  chocolate: { coat: "#7C4B2F", ear: "#5C3620", muzzle: "#BE8C68", bg: "#F3E1D3" },
  cream: { coat: "#F2E4C8", ear: "#D8BF96", muzzle: "#FFF9EE", bg: "#DCEDE2" },
  grey: { coat: "#A3A8AD", ear: "#73797F", muzzle: "#DCDFE2", bg: "#E0E8F1" },
  red: { coat: "#C4703F", ear: "#9E5129", muzzle: "#F2CBA9", bg: "#FBE1D3" },
  spotted: { coat: "#FBF8F3", ear: "#3A332E", muzzle: "#FFFFFF", bg: "#EDE4F1", patch: "#3A332E" },
  brindle: { coat: "#8E6A4A", ear: "#5E4430", muzzle: "#D9B996", bg: "#EFE6CF" },
} satisfies Record<
  string,
  { coat: string; ear: string; muzzle: string; bg: string; brows?: string; patch?: string }
>;

export type Coat = keyof typeof COATS;
export type Ears = "flop" | "perk" | "fold";
export type Portrait = {
  readonly coat: Coat;
  readonly ears: Ears;
}

const INK = "#1B1A18";

const Portrait = <M>(h: Html.H<M>, name: string, portrait: Portrait) => {
  const c: (typeof COATS)[Coat] & { brows?: string; patch?: string } =
    COATS[portrait.coat];
  const ears = {
    perk: [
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
    ],
    flop: [
      h.ellipse.attrs({ cx: "10.2", cy: "21", rx: "4.4", ry: "8.6", transform: "rotate(16 10.2 21)", fill: c.ear }),
      h.ellipse.attrs({ cx: "29.8", cy: "21", rx: "4.4", ry: "8.6", transform: "rotate(-16 29.8 21)", fill: c.ear }),
    ],
    fold: [
      h.path.attrs({ d: "M9.5 17c-.4-3.6 1-6.6 3.8-7.4 1.6-.4 3 .6 3.4 2.1L13 16.8c-1 1.2-2.8 1.4-3.5.2z", fill: c.ear }),
      h.path.attrs({ d: "M30.5 17c.4-3.6-1-6.6-3.8-7.4-1.6-.4-3 .6-3.4 2.1l3.7 5.1c1 1.2 2.8 1.4 3.5.2z", fill: c.ear }),
    ],
  }[portrait.ears];
  const head = h.ellipse.attrs({ cx: "20", cy: "22.5", rx: "11", ry: "10.4", fill: c.coat });
  const patch =
    c.patch !== undefined &&
    h.ellipse.attrs({ cx: "15.4", cy: "20", rx: "4.2", ry: "3.8", fill: c.patch });
  const brows =
    c.brows !== undefined && [
      h.circle.attrs({ cx: "15.6", cy: "17.6", r: "1.1", fill: c.brows }),
      h.circle.attrs({ cx: "24.4", cy: "17.6", r: "1.1", fill: c.brows }),
    ];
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
      // perked ears sit behind the head; the others drape over it
      ...(portrait.ears === "perk" ? [...ears, head] : [head, ...ears]),
      patch,
      ...(brows === false ? [] : brows),
      ...face,
    );
};

/** Initials from grapheme clusters, splitting on hyphens and skipping suffixes ("Jr", "III"). */
export const initials = (name: string): string => {
  const words = name
    .trim()
    .split(/[\s-]+/)
    .filter((word) => word !== "" && !/^(jr|sr|ii|iii|iv)\.?$/i.test(word));
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const first = (word: string | undefined) =>
    word === undefined ? "" : (segmenter.segment(word)[Symbol.iterator]().next().value?.segment ?? "");
  if (words.length === 0) return "?";
  return (first(words[0]) + (words.length > 1 ? first(words.at(-1)) : "")).toUpperCase();
};

const avatarClass = (size: AvatarSize | undefined) => `avatar avatar--${size ?? "md"}`;

export type GuestAvatarOptions = {
  readonly name: string;
  readonly photo?: string | undefined;
  /** Storybook illustration when no photo is available. */
  readonly portrait?: Portrait | undefined;
  readonly size?: AvatarSize | undefined;
  /** Scales in from 0.6: a face that just joined a stack. */
  readonly entering?: boolean | undefined;
}

/** A Guest's face. Same box with or without a photo. */
export const GuestAvatar = <M>(h: Html.H<M>, options: GuestAvatarOptions) =>
  options.portrait === undefined
    ? h.span
        .class(avatarClass(options.size), "avatar--initials", options.entering === true && "is-entering")
        .attrs({ role: "img", "aria-label": options.name })
        .children(
          initials(options.name),
          options.photo !== undefined &&
            h.img
              .attrs({ src: options.photo, alt: "", referrerpolicy: "no-referrer" })
              .style({ position: "absolute", inset: "0" }),
        )
    : h.span
        .class(avatarClass(options.size), options.entering === true && "is-entering")
        .children(Portrait(h, options.name, options.portrait));

/** An empty slot: "add a Guest". */
export const EmptyAvatar = <M>(h: Html.H<M>, size?: AvatarSize) =>
  h.span.class(avatarClass(size), "avatar--empty").children(Icon(h, "plus"));

/** While a photo loads. */
export const LoadingAvatar = <M>(h: Html.H<M>, size?: AvatarSize) =>
  h.span
    .class(avatarClass(size))
    .attr("aria-hidden", "true")
    .children(h.span.class("skeleton skeleton--circle").style({ width: "100%", height: "100%" }));

export type AvatarStackOptions = {
  readonly guests: readonly Omit<GuestAvatarOptions, "size">[];
  readonly size?: AvatarSize | undefined;
  /** Faces shown before "+N"; past it, one fewer face and the count. */
  readonly max?: number | undefined;
}

/** Shows up to four faces by default, replacing the last with a count on overflow. */
export const AvatarStack = <M>(h: Html.H<M>, options: AvatarStackOptions) => {
  const max = options.max ?? 4;
  const shown = options.guests.length > max ? options.guests.slice(0, max - 1) : options.guests;
  const extra = options.guests.length - shown.length;
  return h.span
    .class("avatar-stack")
    .attrs({
      role: "img",
      "aria-label": options.guests.map((guest) => guest.name).join(", "),
    })
    .children(
      shown.map((guest, i) =>
        GuestAvatar(h, { ...guest, size: options.size })
          .key(`${String(i)}:${guest.name}`)
          .style({ zIndex: String(shown.length - i) }),
      ),
      extra > 0 &&
        h.span
          .class(avatarClass(options.size), "avatar--more")
          .attr("aria-hidden", "true")
          .children(`+${String(extra)}`),
    );
};
