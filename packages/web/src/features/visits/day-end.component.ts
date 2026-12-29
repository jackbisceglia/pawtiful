import { Array, Effect } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Button as KitButton } from "effect/ui/kit";

import { animate } from "../../lib/art/animate.js";
import { NightfallSky } from "../../lib/art/nightfall.js";
import { Icon } from "../../ui/Icon.js";

const FADE = 104;

const DrawNightfall = Mount.make(
  "DrawNightfall",
  {},
  Effect.fnUntraced(function* (canvas: HTMLCanvasElement) {
    const link = canvas.closest(".day-end");
    let dawn = 0;

    yield* animate(canvas, () => {
      const box = canvas.getBoundingClientRect();
      if (box.width === 0) return undefined;

      // The same pixels as the sky at the top of the page.
      const pixel = box.width < 1800 ? 2 : 3;
      const width = Math.ceil(box.width / pixel);
      const height = Math.ceil(box.height / pixel);
      const words = Array.map(Array.fromIterable(link?.querySelectorAll(".day-end__label > span") ?? []), (word) => {
        const rect = word.getBoundingClientRect();

        return {
          x: Math.round((rect.x - box.x) / pixel),
          y: Math.round((rect.y - box.y) / pixel),
          width: Math.round(rect.width / pixel),
          height: Math.round(rect.height / pixel),
        };
      });
      const paint = NightfallSky({ width, height, scale: 1, words, fade: FADE / pixel });

      return {
        width,
        height,
        draw: (pixels, seconds) => {
          const chosen = link?.matches(":hover, :focus-visible") === true;
          dawn += (Number(chosen) - dawn) * 0.3;
          paint(pixels, seconds, dawn < 0.01 ? 0 : dawn);
        },
      };
    });

    return Component.noop;
  }),
);

export type DayEndOptions<M> = {
  readonly label: string;
  readonly date: string;
  readonly onNext: M;
};

/** The end of a day’s slots: a night sky that opens the next day. */
export const DayEnd = <M>(h: Html.H<M>, { label, date, onNext }: DayEndOptions<M>) =>
  KitButton(h, { onPress: onNext })
    .class("day-end")
    .children(
      h.canvas.attr("aria-hidden", "true").onMount(DrawNightfall()),
      h.span.class("day-end__label").children(
        h.span.class("day-end__day").children(label),
        " ",
        h.span.class("day-end__date").children(date),
        Icon(h, "chevronRight"),
      ),
    );
