import { Array, Option, String as Str } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Icon } from "./Icon.js";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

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

export const avatarClass = (size: AvatarSize = "md") => `avatar avatar--${size}`;

export type AvatarLook = {
  readonly size?: AvatarSize | undefined;
  readonly entering?: boolean | undefined;
  readonly flat?: boolean | undefined;
};

export type AvatarOptions<M> = AvatarLook &
  (
    | { readonly name: string; readonly src?: string | undefined; readonly child?: undefined }
    | { readonly child: View.Content<M>; readonly src?: undefined }
  );

/** Shows a named image or initials, or a custom child that supplies its own accessible name. */
export const Avatar = <M>(h: Html.H<M>, options: AvatarOptions<M>) => {
  const tile = h.span.class(
    avatarClass(options.size),
    options.flat === true && "avatar--flat",
    options.entering === true && "is-entering",
  );

  if (options.child !== undefined) return tile.children(options.child);

  return Option.match(Option.fromUndefinedOr(options.src), {
    onNone: () =>
      tile
        .class("avatar--initials")
        .attrs({ role: "img", "aria-label": options.name })
        .children(initials(options.name)),
    onSome: (src) => tile.children(h.img.attrs({ src, alt: options.name })),
  });
};

export const EmptyAvatar = <M>(h: Html.H<M>, size?: AvatarSize) =>
  h.span.class(avatarClass(size), "avatar--empty").children(Icon(h, "plus"));

export const LoadingAvatar = <M>(h: Html.H<M>, size?: AvatarSize) =>
  h.span
    .class(avatarClass(size))
    .attr("aria-hidden", "true")
    .children(h.span.class("skeleton").style({ width: "100%", height: "100%", borderRadius: "inherit" }));
