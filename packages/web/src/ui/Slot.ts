import { Array, Boolean, Match, Option, Schema, String as Str } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { ariaBoolean } from "./aria.js";
import { Button, buttonClass, type ButtonOptions } from "./Button.js";
import { AvatarTiles, type RowGuest } from "./GuestAvatar.js";
import { SkeletonText } from "./Skeleton.js";

/** A time of day as minutes after midnight: 1080 is 6:00 pm. */
export type MinuteOfDay = typeof MinuteOfDay.Type;
export const MinuteOfDay = Schema.Int;

export const timeLabel = (minutes: MinuteOfDay) => {
  const hours = Math.floor(minutes / 60);
  const mm = minutes % 60;
  const meridiem = Boolean.match(hours < 12, { onTrue: () => "am", onFalse: () => "pm" });
  return `${String(((hours + 11) % 12) + 1)}:${Str.padStart(String(mm), 2, "0")} ${meridiem}`;
};

export type GuestRowOptions<M> = {
  readonly guests: readonly RowGuest[];
  readonly time: string;
  readonly past?: boolean | undefined;
  readonly max?: number | undefined;
  readonly expanded?: boolean | undefined;
  readonly onPress?: M | undefined;
};

/** A Guest row that doubles as the trigger for the attendance popover. */
export const GuestRow = <M>(h: Html.H<M>, options: GuestRowOptions<M>) => {
  const button = h.button
    .class("dog-row", options.past === true && "dog-row--past")
    .attrs({
      type: "button",
      "aria-label": `See who ${Boolean.match(options.past === true, { onTrue: () => "went", onFalse: () => "is going" })} at ${options.time}`,
      "aria-haspopup": "dialog",
      "aria-expanded": ariaBoolean(options.expanded === true),
    })
    .children(...AvatarTiles(h, { guests: options.guests, max: options.max, muted: options.past }));

  return Option.match(Option.fromUndefinedOr(options.onPress), {
    onNone: () => button,
    onSome: (message) => button.on("click", message),
  });
};

const Paw = <M>(h: Html.H<M>, x: number, y: number, r: number) =>
  h.g.attr("transform", `translate(${String(x)} ${String(y)}) rotate(${String(r)}) scale(1.45)`).children(
    h.ellipse.attrs({ cx: "0", cy: "2.2", rx: "3.1", ry: "2.6" }),
    h.circle.attrs({ cx: "-3.4", cy: "-1.6", r: "1.25" }),
    h.circle.attrs({ cx: "-1.2", cy: "-3.6", r: "1.25" }),
    h.circle.attrs({ cx: "1.2", cy: "-3.6", r: "1.25" }),
    h.circle.attrs({ cx: "3.4", cy: "-1.6", r: "1.25" }),
  );

export type PawTrailOptions = {
  readonly seed?: number | undefined;
  readonly past?: boolean | undefined;
};

const Drifts = [-1, 0, 1, 0.5, -0.5];

export const PawTrail = <M>(h: Html.H<M>, options: PawTrailOptions = {}) => {
  const drift = Option.getOrElse(Array.get(Drifts, (options.seed ?? 0) % Drifts.length), () => 0);
  return h.svg
    .class("paw-trail", options.past === true && "paw-trail--past")
    .attrs({ viewBox: "0 0 128 38", width: "128", height: "38", "aria-hidden": "true" })
    .children(
      Array.makeBy(5, (i) => {
        const side = Boolean.match(i % 2 === 1, { onTrue: () => -1, onFalse: () => 1 });
        return h.g
          .class("paw-trail__step")
          .key(String(i))
          .attr("style", `--i:${String(i)};--o:${(0.3 + i * 0.17).toFixed(2)}`)
          .children(Paw(h, 12 + i * 26, 19 + side * 6 + drift * (i - 2), 90 + side * 10));
      }),
    );
};

export type JoinButtonOptions<M> = Pick<ButtonOptions<M>, "size" | "disabled" | "loading" | "onPress"> & {
  readonly going: boolean;
  readonly time: string;
};

/** A slot’s Join or Going button with the state and time in its accessible name. */
export const JoinButton = <M>(h: Html.H<M>, { size = "xs", going, time, ...options }: JoinButtonOptions<M>) => {
  const state = Boolean.match(going, {
    onTrue: () => ({ label: "Going", variant: "primary" }) as const,
    onFalse: () => ({ label: "Join", variant: "secondary" }) as const,
  });

  return Button(h, { ...options, ...state, size, ariaLabel: `${state.label}, ${time}` });
};

export type SlotOptions<M> = {
  readonly start: MinuteOfDay;
  readonly guests: readonly RowGuest[];
  readonly past?: boolean | undefined;
  readonly going?: boolean | undefined;
  readonly onJoin?: M | undefined;
  readonly guestRow?: View.Content<M> | undefined;
  readonly onGuestRow?: M | undefined;
  readonly guestRowExpanded?: boolean | undefined;
  readonly join?: View.Content<M> | undefined;
};

const countLabel = (count: number) =>
  Match.value(count).pipe(
    Match.when(1, () => "1 dog"),
    Match.orElse(() => `${String(count)} dogs`),
  );

export const Slot = <M>(h: Html.H<M>, options: SlotOptions<M>) => {
  const past = options.past === true;
  const time = timeLabel(options.start);
  return h.div
    .class("slot", past && "slot--past")
    .attr("data-slot", String(options.start))
    .children(
      h.div.class("slot__top").children(
        h.span.class("slot__time").children(time),
        options.guests.length > 0 && h.span.class("slot__count").children(countLabel(options.guests.length)),
        !past &&
          h.span.class("slot__join").children(
            options.join ??
              JoinButton(h, {
                going: options.going === true,
                time,
                onPress: options.onJoin,
              }),
          ),
      ),
      h.div.class("slot__line").children(
        Array.match(options.guests, {
          onEmpty: () => PawTrail(h, { seed: options.start / 30, past }),
          onNonEmpty: (guests) =>
            options.guestRow ??
            GuestRow(h, {
              guests,
              time,
              past,
              expanded: options.guestRowExpanded,
              onPress: options.onGuestRow,
            }),
        }),
      ),
    );
};

export const LoadingSlot = <M>(h: Html.H<M>) =>
  h.div.class("slot").children(
    h.div.class("slot__top").children(
      h.span.class("slot__time").children(SkeletonText(h, "3.5em")),
      h.span.class("slot__join").children(
        h.span.class(buttonClass({ size: "xs" }), "skeleton").style({ width: "4.25em" }),
      ),
    ),
    h.div.class("slot__line").children(SkeletonText(h, "7em")),
  );
