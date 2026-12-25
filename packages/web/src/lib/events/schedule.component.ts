import { Array, Boolean, Effect, Match, Option, Queue, Schema, Stream, String as Str } from "effect";
import { Mount, type View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { ariaBoolean } from "../../ui/aria.js";
import { Button, type ButtonOptions } from "../../ui/Button.js";
import { type Highlight, Highlights } from "../../ui/Card.js";
import { Icon } from "../../ui/Icon.js";
import { AvatarTiles, GuestAvatar, type RowGuest } from "../guests/avatar.component.js";

/** A time of day as minutes after midnight: 1080 is 6:00 pm. */
export type MinuteOfDay = typeof MinuteOfDay.Type;
export const MinuteOfDay = Schema.Int;

export const timeLabel = (minutes: MinuteOfDay) => {
  const hours = Math.floor(minutes / 60);
  const mm = minutes % 60;
  const meridiem = Boolean.match(hours < 12, { onTrue: () => "am", onFalse: () => "pm" });
  return `${String(((hours + 11) % 12) + 1)}:${Str.padStart(String(mm), 2, "0")} ${meridiem}`;
};

export type LocationHeaderOptions<M> = {
  readonly name: string;
  readonly address: string;
  readonly onInfo?: M | undefined;
};

export const LocationHeader = <M>(h: Html.H<M>, options: LocationHeaderOptions<M>) =>
  h.header.class("location-head").children(
    h.h1.class("location-head__title").children(options.name),
    h.p.class("location-head__addr").children(options.address),
    h.span.class("location-head__info").children(
      Button(h, { variant: "ghost", icon: "info", ariaLabel: `About ${options.name}`, onPress: options.onInfo }),
    ),
  );

export type DayBarOptions<M> = {
  readonly label: string;
  readonly date: string;
  readonly onPrevious?: M | undefined;
  readonly onNext?: M | undefined;
};

export const DayBar = <M>(h: Html.H<M>, options: DayBarOptions<M>) =>
  h.div.class("day-bar").children(
    h.span.class("day-bar__label").children(options.label, h.span.class("day-bar__date").children(options.date)),
    Button(h, { size: "sm", icon: "chevronLeft", ariaLabel: "Previous day", onPress: options.onPrevious }),
    Button(h, { size: "sm", icon: "chevronRight", ariaLabel: "Next day", onPress: options.onNext }),
  );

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

const countLabel = (count: number, past: boolean) =>
  Match.value(count).pipe(
    Match.when(0, () => Boolean.match(past, { onTrue: () => "No one", onFalse: () => "Open" })),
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
        h.span.class("slot__count").children(countLabel(options.guests.length, past)),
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

export const NowLine = <M>(h: Html.H<M>, minutes: MinuteOfDay) =>
  h.div.class("now-line").attrs({ role: "separator", "aria-label": `Now, ${timeLabel(minutes)}` });

export type NowPillOptions<M> = {
  readonly direction: "up" | "down";
  readonly shown: boolean;
  readonly onPress?: M | undefined;
};

export const NowPill = <M>(h: Html.H<M>, options: NowPillOptions<M>) =>
  KitButton(h, { onPress: options.onPress })
    .class(
      "btn btn--primary now-pill",
      options.shown && "now-pill--shown",
    )
    .attrs(
      Boolean.match(options.shown, {
        onTrue: () => ({}),
        onFalse: () => ({ "aria-hidden": "true", tabindex: "-1" }) as const,
      }),
    )
    .children(
      Icon(
        h,
        Match.value(options.direction).pipe(
          Match.when("up", () => "arrowUp" as const),
          Match.when("down", () => "arrowDown" as const),
          Match.exhaustive,
        ),
      ),
      "Now",
    );

export type NowSide = typeof NowSide.Type;
export const NowSide = Schema.Literals(["above", "visible", "below"]);

/** Opens the slot list at `openAt` and reports where the now line is. Raising `returns` scrolls back to `returnTo`. */
export const TrackNow = Mount.makeStream(
  "TrackNow",
  { args: { openAt: MinuteOfDay, returnTo: MinuteOfDay, returns: Schema.Finite } },
  (node: HTMLElement, { openAt, returns }, changes) =>
    Stream.callback<NowSide>(
      Effect.fnUntraced(function* (queue) {
        const slotTop = (start: MinuteOfDay) =>
          Option.match(Option.fromNullOr(node.querySelector<HTMLElement>(`[data-slot="${String(start)}"]`)), {
            onNone: () => 0,
            onSome: (row) => row.offsetTop,
          });
        let last: NowSide | undefined;
        const report = () => {
          const line = node.querySelector<HTMLElement>(".now-line");
          if (line === null) return;
          const y = line.offsetTop - node.scrollTop;
          const side = Match.value(y).pipe(
            Match.when((y) => y < 8, (): NowSide => "above"),
            Match.when((y) => y > node.clientHeight - 8, (): NowSide => "below"),
            Match.orElse((): NowSide => "visible"),
          );
          if (side !== last) {
            last = side;
            Queue.offerUnsafe(queue, side);
          }
        };
        node.scrollTop = slotTop(openAt);
        report();
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            node.addEventListener("scroll", report, { passive: true });
          }),
          () =>
            Effect.sync(() => {
              node.removeEventListener("scroll", report);
            }),
        );
        let seen = returns;
        yield* Stream.runForEach(changes, (args) =>
          Effect.sync(() => {
            if (args.returns > seen) node.scrollTo({ top: slotTop(args.returnTo), behavior: "smooth" });
            seen = args.returns;
          }),
        ).pipe(Effect.forkScoped);
      }),
    ),
);

export type User =
  | { readonly kind: "you" }
  | { readonly kind: "friend"; readonly name: string }
  | { readonly kind: "other"; readonly name: string }
  | { readonly kind: "hidden" };

export type WhoEntry = {
  readonly guest: RowGuest;
  readonly user: User;
};

const UserLine = <M>(h: Html.H<M>, user: User) =>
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
          h.div.children(h.b.class("who-list__name").children(entry.guest.name), UserLine(h, entry.user)),
        ),
    ),
  );

export type AboutOptions<M> = {
  readonly name: string;
  readonly description: string;
  readonly highlights: readonly Highlight[];
  readonly onDone?: M | undefined;
}

export const AboutContent = <M>(h: Html.H<M>, options: AboutOptions<M>) => [
  h.h2.class("sheet__title").children(options.name),
  h.p.class("sheet__body").children(options.description),
  Highlights(h, options.highlights),
  Button(h, { variant: "primary", size: "lg", block: true, label: "Done", onPress: options.onDone }),
];
