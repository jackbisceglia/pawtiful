import { Effect, Schema } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import { noise, pack, smoothstep, threshold } from "../../lib/art/dither.js";
import { paintStill } from "../../lib/art/still.js";

const HEIGHT = 120;

// Widths differ by a multiple of 8, the size of the dither grid, so a press keeps the hovered dots and adds to them.
const Washes = {
  hover: { width: 170, cover: 0.66 },
  press: { width: 250, cover: 1 },
};

const Cobalt = pack("#BFCDEC");

// Painted once, so hovering only fades a finished picture and never waits on a busy page.
const PaintWash = Mount.make(
  "PaintWash",
  { args: { width: Schema.Finite, cover: Schema.Finite } },
  (canvas: HTMLCanvasElement, { width, cover }) =>
    Effect.sync(() => {
      paintStill(canvas, {
        width,
        height: HEIGHT,
        color: (x, y) => {
          const across = x / width;
          const tone = cover * smoothstep(0, 1.1, across + (noise(x * 0.04, y * 0.1) - 0.5) * 0.2 * (1 - across));

          return tone > threshold(x, y) ? Cobalt : 0;
        },
      });

      return Component.noop;
    }),
);

/** A dithered edge of cobalt. The stylesheet shows one while the card around it is hovered and both while it is pressed. */
export const Wash = <M>(h: Html.H<M>, state: keyof typeof Washes) =>
  h.canvas.class(`parks__wash parks__wash--${state}`).attr("aria-hidden", "true").onMount(PaintWash(Washes[state]));
