import { Array, Effect, Queue, Record, Schema, Stream } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import type { Coat, Ears, RowGuest } from "../../lib/guests/avatar.component.js";
import { JoinButton, Slot, timeLabel } from "../../lib/events/schedule.component.js";
import { Icon } from "../../ui/Icon.js";

/** Made-up parks. The first is the one chosen, and the one the visit beside it is planned for. */
const Parks = [
  { name: "Maple Street Dog Park", going: "14 dogs" },
  { name: "Riverside Dog Run", going: "9 dogs" },
  { name: "Hillcrest Park", going: "6 dogs" },
  { name: "Orchard Field", going: "3 dogs" },
] as const;

/** A picture of the park dropdown, open with the first park chosen. */
export const ParkPicker = <M>(h: Html.H<M>) =>
  h.div.class("picker").children(
    h.div.class("picker__field").children(
      Icon(h, "mapPin"),
      h.span.class("picker__name").children(Parks[0].name),
      Icon(h, "chevronDown"),
    ),
    h.div.class("picker__list").children(
      Array.map(Parks, ({ name, going }, i) =>
        h.div
          .class("picker__park", i === 0 && "picker__park--chosen")
          .key(name)
          .children(
            h.span.class("picker__name").children(name),
            h.span.class("picker__going").children(going),
            h.span.class("picker__check").children(i === 0 && Icon(h, "check")),
          ),
      ),
    ),
  );

const guest = (id: string, coat: Coat, ears: Ears): RowGuest => ({ id, name: id, portrait: { coat, ears } });
const arriving = (guest: RowGuest): RowGuest => ({ ...guest, entering: true });

const Yours = arriving(guest("yours", "black", "flop"));
const Early = [guest("a", "chocolate", "fold"), guest("b", "grey", "flop")];
const Third = arriving(guest("c", "cream", "perk"));
const Fourth = arriving(guest("d", "golden", "perk"));
const Later = [guest("e", "spotted", "flop"), guest("f", "red", "fold")];

const SIX = 18 * 60;
const HALF_PAST_SIX = SIX + 30;

/** Each moment of the demo: who's at 6:00, what the pointer is doing, and how long it lasts in milliseconds. */
const Moments = {
  quiet: { guests: Early, pointer: "away", lasts: 1300 },
  third: { guests: [...Early, Third], pointer: "away", lasts: 900 },
  fourth: { guests: [...Early, Third, Fourth], pointer: "away", lasts: 1000 },
  reaching: { guests: [...Early, Third, Fourth], pointer: "over", lasts: 1000 },
  pressing: { guests: [...Early, Third, Fourth], pointer: "press", lasts: 160 },
  joined: { guests: [Yours, ...Early, Third, Fourth], pointer: "over", lasts: 1100 },
  settled: { guests: [Yours, ...Early, Third, Fourth], pointer: "away", lasts: 3000 },
  clearing: { guests: [Yours, ...Early, Third, Fourth], pointer: "away", lasts: 260 },
} as const;
const Moment = Schema.Literals(["quiet", "third", "fourth", "reaching", "pressing", "joined", "settled", "clearing"]);
type Moment = typeof Moment.Type;
const Order = Record.keys(Moments);

/** Plays the moments in a loop while the demo is on screen. People who ask for less motion see it settled. */
const PlayVisit = Mount.makeStream("PlayVisit", {}, (node: HTMLElement) =>
  Stream.callback<Moment>(
    Effect.fnUntraced(function* (queue) {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)");
      let timer = 0;
      let visible = false;

      const show = (index: number) => {
        const moment = Order[index % Order.length] ?? "settled";
        Queue.offerUnsafe(queue, moment);
        timer = window.setTimeout(() => {
          show(index + 1);
        }, Moments[moment].lasts);
      };
      const play = () => {
        window.clearTimeout(timer);
        if (still.matches) Queue.offerUnsafe(queue, "settled");
        else if (visible) show(0);
        else Queue.offerUnsafe(queue, "quiet");
      };
      const sightings = new IntersectionObserver(
        (entries) => {
          const ratio = entries.at(-1)?.intersectionRatio ?? 0;
          // Start once most of it shows, and only rewind when none of it does.
          const next = visible ? ratio > 0 : ratio >= 0.6;
          if (next === visible) return;
          visible = next;
          play();
        },
        { threshold: [0, 0.6] },
      );

      yield* Effect.acquireRelease(
        Effect.sync(() => {
          play();
          sightings.observe(node);
          still.addEventListener("change", play);
        }),
        () =>
          Effect.sync(() => {
            window.clearTimeout(timer);
            sightings.disconnect();
            still.removeEventListener("change", play);
          }),
      );
    }),
  ),
);

const VisitMessage = UiSchema.TaggedEnum({ Reached: { moment: Moment } });

/** A picture of a visit being planned: dogs sign up for 6:00, then the pointer joins them. */
export const VisitDemo = Html.component({
  name: "VisitDemo",
  model: Schema.Struct({ moment: Moment }),
  message: VisitMessage,
}).make({
  init: () => ({ moment: "settled" as const }),
  update: {
    Reached: ($, { moment }) => $.evolve({ moment: () => moment }),
  },
  view: (h, { moment }) => {
    const { guests, pointer } = Moments[moment];
    const going = Array.contains(guests, Yours);
    return h.div
      .class("visit", moment === "clearing" && "visit--clearing")
      .onMount(PlayVisit().pipe(Mount.map((moment) => VisitMessage.Reached({ moment }))))
      .children(
        h.div.class("visit__head").children(
          h.span.class("visit__park").children(Parks[0].name),
          h.span.class("visit__day").children("Today"),
        ),
        Slot(h, {
          start: SIX,
          guests,
          join: JoinButton(h, { going, time: timeLabel(SIX) }).class(pointer === "press" && "is-active"),
        }),
        Slot(h, { start: HALF_PAST_SIX, guests: Later }),
        h.span.class("visit__pointer", `visit__pointer--${pointer}`).children(
          h.svg.attrs({ viewBox: "0 0 20 22", width: "20", height: "22" }).children(
            h.path.attrs({ d: "M3 2l13.5 9.2-6 1.2 3.4 6.4-2.9 1.5-3.3-6.5L3 18z" }),
          ),
        ),
      );
  },
});
