import { Boolean, Effect, Match, Option, Queue, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { Icon, type IconName } from "../../ui/Icon.js";
import { MinuteOfDay, timeLabel } from "../../ui/Slot.js";

export const NowLine = <M>(h: Html.H<M>, minutes: MinuteOfDay) =>
  h.div.class("now-line").attrs({ role: "separator", "aria-label": `Now, ${timeLabel(minutes)}` });

/** What the pill points to: the now line when it's out of view, or else the next Guests when they are. */
export type PillTarget = typeof PillTarget.Type;
export const PillTarget = Schema.Literals(["above", "below", "next", "none"]);

const Scroll = Schema.Struct({ to: MinuteOfDay, count: Schema.Finite });

/** Opens the slot list at `openAt` and reports what the pill should point to. Raising `scroll.count` scrolls to `scroll.to`. */
export const TrackNow = Mount.makeStream(
  "TrackNow",
  { args: { openAt: MinuteOfDay, nextAt: Schema.NullOr(MinuteOfDay), scroll: Scroll } },
  (node: HTMLElement, { openAt, nextAt, scroll }, changes) =>
    Stream.callback<PillTarget>(
      Effect.fnUntraced(function* (queue) {
        const slotTop = (start: MinuteOfDay) =>
          Option.match(Option.fromNullOr(node.querySelector<HTMLElement>(`[data-slot="${String(start)}"]`)), {
            onNone: () => 0,
            // offsetTop rounds to CSS pixels and can move the initial CSS scroll target by a device pixel.
            onSome: (row) => node.scrollTop + (row.getBoundingClientRect().top - node.getBoundingClientRect().top),
          });
        let next = nextAt;
        let last: PillTarget | undefined;
        const nextIsBelow = () =>
          next !== null &&
          slotTop(next) - node.scrollTop > node.clientHeight - Number.parseFloat(getComputedStyle(node).paddingBottom);
        const report = () => {
          const line = node.querySelector<HTMLElement>(".now-line");
          if (line === null) return;
          const y = line.offsetTop - node.scrollTop;
          const target = Match.value(y).pipe(
            // Just after midnight the line is the top of the list, with nothing above it to scroll to.
            Match.when((y) => y < Math.min(8, line.offsetTop), (): PillTarget => "above"),
            Match.when((y) => y > node.clientHeight - 8, (): PillTarget => "below"),
            Match.orElse((): PillTarget => (nextIsBelow() ? "next" : "none")),
          );
          if (target !== last) {
            last = target;
            Queue.offerUnsafe(queue, target);
          }
        };
        node.scrollTop = slotTop(openAt);
        report();
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            node.addEventListener("scroll", report, { passive: true });
            const resized = new ResizeObserver(report);
            resized.observe(node);
            return resized;
          }),
          (resized) =>
            Effect.sync(() => {
              node.removeEventListener("scroll", report);
              resized.disconnect();
            }),
        );
        let seen = scroll.count;
        yield* Stream.runForEach(changes, (args) =>
          Effect.sync(() => {
            if (args.scroll.count > seen) {
              const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              node.scrollTo({ top: slotTop(args.scroll.to), behavior: still ? "instant" : "smooth" });
            }
            seen = args.scroll.count;
            next = args.nextAt;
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
