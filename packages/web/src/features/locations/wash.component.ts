import { Effect } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import { noise, pack, smoothstep, threshold } from "../../lib/art/dither.js";

const WIDTH = 170;
const HEIGHT = 120;

const Cobalt = pack("#BFCDEC");

// Painted once, so hovering only fades a finished picture and never waits on a busy page.
const PaintWash = Mount.make("PaintWash", {}, (canvas: HTMLCanvasElement) =>
  Effect.sync(() => {
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    const context = canvas.getContext("2d");
    const image = context?.createImageData(WIDTH, HEIGHT);
    if (context === null || image === undefined) return Component.noop;

    new Uint32Array(image.data.buffer).set(
      Uint32Array.from({ length: WIDTH * HEIGHT }, (_, i) => {
        const x = i % WIDTH;
        const y = Math.floor(i / WIDTH);
        const across = x / WIDTH;
        const cover = 0.66 * smoothstep(0, 1.1, across + (noise(x * 0.04, y * 0.1) - 0.5) * 0.2 * (1 - across));

        return cover > threshold(x, y) ? Cobalt : 0;
      }),
    );
    context.putImageData(image, 0, 0);

    return Component.noop;
  }),
);

/** A dithered edge of cobalt. The stylesheet shows it while the card around it is hovered. */
export const Wash = <M>(h: Html.H<M>) =>
  h.canvas.class("parks__wash").attr("aria-hidden", "true").onMount(PaintWash());
