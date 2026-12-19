import { Effect, Queue, Schema, Stream } from "effect";
import { Mount, type View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { avatarTiles, GuestAvatar, type RowGuest } from "./Avatar.js";
import { Button, JoinButton } from "./Button.js";
import { type Highlight, Highlights } from "./Card.js";
import { Icon } from "./Icon.js";

/* The park page's pieces, from the locked prototype
 * (tools/design-system/explorations/2026-12-18-slots-minimal). Styles are in
 * src/styles/schedule.css. */

/* ── Time ─────────────────────────────────────────────────────────────────── */

/** "6:00 pm" from minutes after midnight. */
export const timeLabel = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const mm = minutes % 60;
  return `${String(((hours + 11) % 12) + 1)}:${String(mm).padStart(2, "0")} ${hours < 12 ? "am" : "pm"}`;
};

/* ── Location header ──────────────────────────────────────────────────────── */

export type LocationHeaderOptions<M> = {
  readonly name: string;
  readonly address: string;
  /** The info button opens the About sheet. */
  readonly onInfo?: M | undefined;
}

/** The Location's name, its address, and an info button. */
export const LocationHeader = <M>(h: Html.H<M>, options: LocationHeaderOptions<M>) =>
  h.header.class("location-head").children(
    h.h1.class("location-head__title").children(options.name),
    h.p.class("location-head__addr").children(options.address),
    h.span.class("location-head__info").children(
      Button(h, { variant: "ghost", icon: "info", ariaLabel: `About ${options.name}`, onPress: options.onInfo }),
    ),
  );

/* ── Day bar ──────────────────────────────────────────────────────────────── */

export type DayBarOptions<M> = {
  /** "Today", "Tomorrow" or the weekday. */
  readonly label: string;
  /** "Friday, December 18" */
  readonly date: string;
  readonly onPrevious?: M | undefined;
  readonly onNext?: M | undefined;
}

/** The day you're looking at, with previous / next. Casts the header's shadow. */
export const DayBar = <M>(h: Html.H<M>, options: DayBarOptions<M>) =>
  h.div.class("day-bar").children(
    h.span.class("day-bar__label").children(options.label, h.span.class("day-bar__date").children(options.date)),
    Button(h, { size: "sm", icon: "chevron-left", ariaLabel: "Previous day", onPress: options.onPrevious }),
    Button(h, { size: "sm", icon: "chevron-right", ariaLabel: "Next day", onPress: options.onNext }),
  );

/* ── Dogs in a slot ───────────────────────────────────────────────────────── */

export type DogRowOptions<M> = {
  readonly guests: readonly RowGuest[];
  /** "6:00 pm", for the label. */
  readonly time: string;
  readonly past?: boolean | undefined;
  /** Tiles before "+N". */
  readonly max?: number | undefined;
  readonly expanded?: boolean | undefined;
  readonly onPress?: M | undefined;
}

/**
 * The dogs in a slot: one button that opens who's going. Tiles never
 * overlap. Past slots lie flat and greyed. To anchor a popover, pass this as
 * the popover trigger's `element`.
 */
export const DogRow = <M>(h: Html.H<M>, options: DogRowOptions<M>) => {
  const button = h.button
    .class("dog-row", options.past === true && "dog-row--past")
    .attrs({
      type: "button",
      "aria-label": `See who ${options.past === true ? "went" : "is going"} at ${options.time}`,
      "aria-haspopup": "dialog",
      "aria-expanded": options.expanded === true ? "true" : "false",
    })
    .children(...avatarTiles(h, { guests: options.guests, max: options.max, muted: options.past }));
  return options.onPress === undefined ? button : button.on("click", options.onPress);
};

/* ── Paw trail: an empty slot ─────────────────────────────────────────────── */

const paw = <M>(h: Html.H<M>, x: number, y: number, r: number) =>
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
}

/**
 * Five faint prints, fading in left to right. Hovering the slot presses them
 * in one after another (2.2s each, 420ms apart). Decorative.
 */
export const PawTrail = <M>(h: Html.H<M>, options: PawTrailOptions = {}) => {
  const drift = [-1, 0, 1, 0.5, -0.5][(options.seed ?? 0) % 5] ?? 0;
  return h.svg
    .class("paw-trail", options.past === true && "paw-trail--past")
    .attrs({ viewBox: "0 0 128 38", width: "128", height: "38", "aria-hidden": "true" })
    .children(
      Array.from({ length: 5 }, (_, i) =>
        h.g
          .class("paw-trail__step")
          .key(String(i))
          .attr("style", `--i:${String(i)};--o:${(0.3 + i * 0.17).toFixed(2)}`)
          .children(paw(h, 12 + i * 26, 19 + (i % 2 === 1 ? -6 : 6) + drift * (i - 2), 90 + (i % 2 === 1 ? -10 : 10))),
      ),
    );
};

/* ── Slot row ─────────────────────────────────────────────────────────────── */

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
}

const countLabel = (count: number, past: boolean) =>
  count === 0 ? (past ? "No one" : "Open") : `${String(count)} ${count === 1 ? "dog" : "dogs"}`;

/**
 * A 30-minute slot, labelled by its start. Title line: time · count · Join.
 * Then the dogs at full width, or a paw trail when it's open. Past slots
 * have no Join.
 */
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
        options.guests.length === 0
          ? PawTrail(h, { seed: options.start / 30, past })
          : (options.dogs ??
              DogRow(h, {
                guests: options.guests,
                time,
                past,
                expanded: options.dogsExpanded,
                onPress: options.onDogs,
              })),
      ),
    );
};

/* ── Now ──────────────────────────────────────────────────────────────────── */

/** A hairline across the list at the current time, calendar style. */
export const NowLine = <M>(h: Html.H<M>, minutes: number) =>
  h.div.class("now-line").attrs({ role: "separator", "aria-label": `Now, ${timeLabel(minutes)}` });

export type NowPillOptions<M> = {
  /** Which way now is: the arrow points back to it. */
  readonly direction: "up" | "down";
  /** Only while the now line is off screen. */
  readonly shown: boolean;
  readonly onPress?: M | undefined;
}

/** "Now", floating at the bottom of the list while the now line is out of view. */
export const NowPill = <M>(h: Html.H<M>, options: NowPillOptions<M>) =>
  KitButton(h, { onPress: options.onPress })
    .class(
      "btn btn--primary now-pill",
      options.shown && "now-pill--shown",
    )
    .attrs({ "aria-hidden": options.shown ? undefined : "true", tabindex: options.shown ? undefined : "-1" })
    .children(Icon(h, options.direction === "up" ? "arrow-up" : "arrow-down"), "Now");

/** Where the now line is relative to the visible part of the list. */
export const NowSide = Schema.Literals(["above", "visible", "below"]);
export type NowSide = typeof NowSide.Type;

/**
 * On the slot list: opens it with the slot `openAt` at the top, reports
 * where the now line is as it scrolls, and scrolls smoothly to `returnTo`
 * each time `returns` goes up (the Now pill was pressed).
 */
export const TrackNow = Mount.makeStream(
  "TrackNow",
  { args: { openAt: Schema.Finite, returnTo: Schema.Finite, returns: Schema.Finite } },
  (node: HTMLElement, { openAt, returns }, changes) =>
    Stream.callback<NowSide>(
      Effect.fnUntraced(function* (queue) {
        const slotTop = (start: number) =>
          node.querySelector<HTMLElement>(`[data-slot="${String(start)}"]`)?.offsetTop ?? 0;
        let last: NowSide | undefined;
        const report = () => {
          const line = node.querySelector<HTMLElement>(".now-line");
          if (line === null) return;
          const y = line.offsetTop - node.scrollTop;
          const side: NowSide = y < 8 ? "above" : y > node.clientHeight - 8 ? "below" : "visible";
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

/* ── Who's going ──────────────────────────────────────────────────────────── */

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
}

const userLine = <M>(h: Html.H<M>, user: User) => {
  switch (user.kind) {
    case "you":
      return h.span.class("who-list__user who-list__user--friend").children("Yours");
    case "friend":
      return h.span.class("who-list__user who-list__user--friend").children(user.name);
    case "other":
      return h.span.class("who-list__user").children(user.name);
    case "hidden":
      return h.span.class("who-list__user who-list__user--hidden").children("Owner hidden");
  }
};

/** Each dog and its owner: yours, a friend (brand), someone, or hidden. */
export const WhoList = <M>(h: Html.H<M>, entries: readonly WhoEntry[]) =>
  h.ul.class("who-list").children(
    entries.map((entry) =>
      h.li
        .class("who-list__item")
        .key(entry.guest.id)
        .children(
          GuestAvatar(h, { ...entry.guest, size: "md" }),
          h.div.children(h.b.class("who-list__name").children(entry.guest.name), userLine(h, entry.user)),
        ),
    ),
  );

/* ── About sheet ──────────────────────────────────────────────────────────── */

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
