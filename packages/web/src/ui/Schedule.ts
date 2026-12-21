import { Array, Boolean, Effect, Match, Option, Queue, Schema, Stream, String as Str } from "effect";
import { Mount, type View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { AvatarTiles, GuestAvatar, type RowGuest } from "./Avatar.js";
import { ariaBoolean } from "./aria.js";
import { Button, JoinButton } from "./Button.js";
import { type Highlight, Highlights } from "./Card.js";
import { Icon } from "./Icon.js";

/** "6:00 pm" from minutes after midnight. */
export const timeLabel = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const mm = minutes % 60;
  const meridiem = Boolean.match(hours < 12, { onTrue: () => "am", onFalse: () => "pm" });
  return `${String(((hours + 11) % 12) + 1)}:${Str.padStart(String(mm), 2, "0")} ${meridiem}`;
};

export type LocationHeaderOptions<M> = {
  readonly name: string;
  readonly address: string;
  /** Sent when the info button is pressed, to open the About sheet. */
  readonly onInfo?: M | undefined;
};

/** The Location's name, its address, and an info button. */
export const LocationHeader = <M>(h: Html.H<M>, options: LocationHeaderOptions<M>) =>
  h.header.class("location-head").children(
    h.h1.class("location-head__title").children(options.name),
    h.p.class("location-head__addr").children(options.address),
    h.span.class("location-head__info").children(
      Button(h, { variant: "ghost", icon: "info", ariaLabel: `About ${options.name}`, onPress: options.onInfo }),
    ),
  );

export type DayBarOptions<M> = {
  /** "Today", "Tomorrow" or the weekday. */
  readonly label: string;
  /** "Friday, December 18" */
  readonly date: string;
  readonly onPrevious?: M | undefined;
  readonly onNext?: M | undefined;
};

/** The day you're looking at, with previous / next. Casts the header's shadow. */
export const DayBar = <M>(h: Html.H<M>, options: DayBarOptions<M>) =>
  h.div.class("day-bar").children(
    h.span.class("day-bar__label").children(options.label, h.span.class("day-bar__date").children(options.date)),
    Button(h, { size: "sm", icon: "chevronLeft", ariaLabel: "Previous day", onPress: options.onPrevious }),
    Button(h, { size: "sm", icon: "chevronRight", ariaLabel: "Next day", onPress: options.onNext }),
  );

export type DogRowOptions<M> = {
  readonly guests: readonly RowGuest[];
  /** "6:00 pm", for the label. */
  readonly time: string;
  readonly past?: boolean | undefined;
  /** Tiles before "+N". */
  readonly max?: number | undefined;
  readonly expanded?: boolean | undefined;
  readonly onPress?: M | undefined;
};

/** A slot's dogs as one button that opens who's going; pass it as a popover trigger's `element`. */
export const DogRow = <M>(h: Html.H<M>, options: DogRowOptions<M>) => {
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
  /** Varies the drift, so no two rows look stamped. A slot's index works. */
  readonly seed?: number | undefined;
  readonly past?: boolean | undefined;
};

const Drifts = [-1, 0, 1, 0.5, -0.5];

/** Five faint, decorative paw prints for an open slot; hovering the slot walks them. */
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

export type SlotOptions<M> = {
  /** Minutes after midnight; also the row's `data-slot`. */
  readonly start: number;
  readonly guests: readonly RowGuest[];
  readonly past?: boolean | undefined;
  /** You've joined. */
  readonly going?: boolean | undefined;
  readonly onJoin?: M | undefined;
  /** The dogs, when they need more than a plain button (a popover trigger). */
  readonly dogs?: View.Content<M> | undefined;
  readonly onDogs?: M | undefined;
  readonly dogsExpanded?: boolean | undefined;
  /** Replaces the Join button, when it needs more than the default. */
  readonly join?: View.Content<M> | undefined;
};

const countLabel = (count: number, past: boolean) =>
  Match.value(count).pipe(
    Match.when(0, () => Boolean.match(past, { onTrue: () => "No one", onFalse: () => "Open" })),
    Match.when(1, () => "1 dog"),
    Match.orElse(() => `${String(count)} dogs`),
  );

/** A 30-minute slot labelled by its start: time, count and Join, then its dogs or a paw trail. */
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
            options.dogs ??
            DogRow(h, {
              guests,
              time,
              past,
              expanded: options.dogsExpanded,
              onPress: options.onDogs,
            }),
        }),
      ),
    );
};

/** A hairline across the list at the current time, calendar style. */
export const NowLine = <M>(h: Html.H<M>, minutes: number) =>
  h.div.class("now-line").attrs({ role: "separator", "aria-label": `Now, ${timeLabel(minutes)}` });

export type NowPillOptions<M> = {
  /** Which way now is: the arrow points back to it. */
  readonly direction: "up" | "down";
  /** Only while the now line is off screen. */
  readonly shown: boolean;
  readonly onPress?: M | undefined;
};

/** "Now", floating at the bottom of the list while the now line is out of view. */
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

/** Where the now line is relative to the visible part of the list. */
export type NowSide = typeof NowSide.Type;
export const NowSide = Schema.Literals(["above", "visible", "below"]);

/** Opens the slot list at `openAt` and reports where the now line is. Raising `returns` scrolls back to `returnTo`. */
export const TrackNow = Mount.makeStream(
  "TrackNow",
  { args: { openAt: Schema.Finite, returnTo: Schema.Finite, returns: Schema.Finite } },
  (node: HTMLElement, { openAt, returns }, changes) =>
    Stream.callback<NowSide>(
      Effect.fnUntraced(function* (queue) {
        const slotTop = (start: number) =>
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

/** Whose Guest it is, as the who's-going list shows it. */
export type User =
  | { readonly kind: "you" }
  | { readonly kind: "friend"; readonly name: string }
  | { readonly kind: "other"; readonly name: string }
  /** Not on their profile. */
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

/** Each dog and its owner: yours, a friend (brand), someone, or hidden. */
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

/** The About sheet's content: title, a line, highlights, Done. */
export const AboutContent = <M>(h: Html.H<M>, options: AboutOptions<M>) => [
  h.h2.class("sheet__title").children(options.name),
  h.p.class("sheet__body").children(options.description),
  Highlights(h, options.highlights),
  Button(h, { variant: "primary", size: "lg", block: true, label: "Done", onPress: options.onDone }),
];
