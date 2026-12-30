import { Boolean, Effect, Match, Option, Queue, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { Icon, type IconName } from "../../ui/Icon.js";
import { MinuteOfDay, timeLabel } from "../../ui/Slot.js";

export const NowLine = <M>(h: Html.H<M>, minutes: MinuteOfDay) =>
  h.div.class("now-line").attrs({ role: "separator", "aria-label": `Now, ${timeLabel(minutes)}` });

export type NowSide = typeof NowSide.Type;
export const NowSide = Schema.Literals(["above", "visible", "below"]);

/** Opens the slot list at `openAt` and reports where the now line is. Raising `returns` scrolls back there. */
export const TrackNow = Mount.makeStream(
  "TrackNow",
  { args: { openAt: MinuteOfDay, returns: Schema.Finite } },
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
            // Just after midnight the line is the top of the list, with nothing above it to scroll to.
            Match.when((y) => y < Math.min(8, line.offsetTop), (): NowSide => "above"),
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
            if (args.returns > seen) {
              const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              node.scrollTo({ top: slotTop(args.openAt), behavior: still ? "instant" : "smooth" });
            }
            seen = args.returns;
            report();
          }),
        ).pipe(Effect.forkScoped);
      }),
    ),
);

const Directions = {
  up: "arrowUp",
  down: "arrowDown",
  left: "chevronLeft",
  right: "chevronRight",
} as const satisfies Record<string, IconName>;

export type NowPillOptions<M> = {
  readonly direction: keyof typeof Directions;
  readonly shown: boolean;
  readonly label?: string | undefined;
  readonly onPress?: M | undefined;
};

export const NowPill = <M>(h: Html.H<M>, { direction, shown, label = "Now", onPress }: NowPillOptions<M>) =>
  KitButton(h, { onPress })
    .class("btn btn--primary now-pill", shown && "now-pill--shown")
    .attrs(
      Boolean.match(shown, {
        onTrue: () => ({}),
        onFalse: () => ({ "aria-hidden": "true", tabindex: "-1" }) as const,
      }),
    )
    .children(Icon(h, Directions[direction]), label);
