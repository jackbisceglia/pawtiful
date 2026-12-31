import { Effect } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import { clamp, noise, ramp, shade, threshold } from "../../lib/art/dither.js";
import { paintStill } from "../../lib/art/still.js";

const WIDTH = 320;
const HEIGHT = 80;

// Neighbors are close in color, so the dots between them stay quiet.
const Dusk = ramp("#213B7C", "#28458F", "#2F50A4", "#4A5DAA", "#6A6CAC", "#8B7DAD", "#AC90AC", "#C8A2A8");

const PaintSunset = Mount.make("PaintSunset", {}, (canvas: HTMLCanvasElement) =>
  Effect.sync(() => {
    paintStill(canvas, {
      width: WIDTH,
      height: HEIGHT,
      color: (x, y) => {
        const down = y / (HEIGHT - 1);
        const glow = clamp(1 - Math.hypot((WIDTH * 0.92 - x) / 170, (HEIGHT + 4 - y) / 34)) ** 1.2;
        const drift = (noise(x * 0.03, y * 0.09) - 0.5) * 0.06 * down;

        return shade(Dusk, down * 0.3 + glow * 0.72 + drift, threshold(x, y));
      },
    });

    return Component.noop;
  }),
);

/** The end of a sunset, for the band behind a Location's name. */
export const Sunset = <M>(h: Html.H<M>) =>
  h.canvas.class("location-details__sunset").attr("aria-hidden", "true").onMount(PaintSunset());
