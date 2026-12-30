import { Effect, Match, Option, Queue, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Button } from "../ui/Button.js";
import { type Highlight, Highlights } from "../ui/Card.js";
import { MinuteOfDay } from "../ui/Slot.js";

// The parts of the park page design no page uses yet. Move each piece out when one does.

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
