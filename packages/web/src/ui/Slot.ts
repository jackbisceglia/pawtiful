import { Array, Boolean, Match, Option, Schema, String as Str } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { ariaBoolean } from "./aria.js";
import { Button, type ButtonOptions } from "./Button.js";
import { AvatarTiles, type RowGuest } from "./GuestAvatar.js";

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
  readonly wideMax?: number | undefined;
  readonly expanded?: boolean | undefined;
  readonly onPress?: M | undefined;
};

/** A Guest row that doubles as the trigger for the attendance popover. */
export const GuestRow = <M>(h: Html.H<M>, options: GuestRowOptions<M>) => {
  const { past = false, expanded = false } = options;
  const button = h.button
    .class("dog-row", past && "dog-row--past")
    .attrs({
      type: "button",
      "aria-label": `See who ${Boolean.match(past, { onTrue: () => "went", onFalse: () => "is going" })} at ${options.time}`,
      "aria-haspopup": "dialog",
      "aria-expanded": ariaBoolean(expanded),
    })
    .children(...AvatarTiles(h, { guests: options.guests, max: options.max, wideMax: options.wideMax, muted: past }));

  return Option.match(Option.fromUndefinedOr(options.onPress), {
    onNone: () => button,
    onSome: (message) => button.on("click", message),
  });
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
  readonly pending?: boolean;
  readonly joinDisabled?: boolean;
  readonly guests: readonly RowGuest[];
  readonly past?: boolean | undefined;
  readonly going?: boolean | undefined;
  readonly onJoin?: M | undefined;
  readonly guestRow?: View.Content<M> | undefined;
  readonly onGuestRow?: M | undefined;
  readonly guestRowExpanded?: boolean | undefined;
  readonly join?: View.Content<M> | undefined;
};

export const countLabel = (count: number) =>
  Match.value(count).pipe(
    Match.when(1, () => "1 dog"),
    Match.orElse(() => `${String(count)} dogs`),
  );

export const Slot = <M>(h: Html.H<M>, options: SlotOptions<M>) => {
  const { start, past = false, pending = false, going = false, guests } = options;
  const time = timeLabel(start);

  return h.div
    .class("slot", past && "slot--past")
    .attr("data-slot", String(start))
    .children(
      h.div.class("slot__top").children(
        h.span.class("slot__time").children(time),
        Array.isReadonlyArrayNonEmpty(guests) && h.span.class("slot__count").children(countLabel(guests.length)),
        !past &&
          h.span.class("slot__join").key("join").children(
            Boolean.match(pending, {
              onTrue: () => JoinButton(h, { going: false, time, disabled: true }),
              onFalse: () => options.join ?? JoinButton(h, { going, time, disabled: options.joinDisabled, onPress: options.onJoin }),
            }),
          ),
      ),
      h.div.class("slot__line").children(
        Boolean.match(pending, {
          onTrue: () =>
            h.span.class("slot__pending").attr("aria-hidden", "true").children(
              Array.makeBy(2, () => h.span.class("slot__tile").children(h.span.class("skeleton"))),
            ),
          onFalse: () =>
            Array.match(guests, {
              onEmpty: () => undefined,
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
        }),
      ),
    );
};
