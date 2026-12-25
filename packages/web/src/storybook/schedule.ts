import { Array, Boolean, Effect, Match, Option, Queue, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { MinuteOfDay, timeLabel } from "../routes/(marketing)/landing/demo/slot.component.js";
import { Button } from "../ui/Button.js";
import { type Highlight, Highlights } from "../ui/Card.js";
import { GuestAvatar, type RowGuest } from "../ui/GuestAvatar.js";
import { Icon } from "../ui/Icon.js";

// The design for a schedule page nobody has built yet. Move each piece out when a page uses it.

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
