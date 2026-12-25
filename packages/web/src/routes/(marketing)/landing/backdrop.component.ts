import { Effect } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import { animate } from "../../../lib/art/animate.js";
import { layouts, scene } from "./art/scene.js";

const DrawBackdrop = Mount.make(
  "DrawBackdrop",
  {},
  Effect.fnUntraced(function* (canvas: HTMLCanvasElement) {
    const section = canvas.closest(".hero") ? "hero" : "footer";
    let current: (typeof layouts)[number] | undefined;

    yield* animate(canvas, () => {
      // Match the CSS frame to prevent a jump when the canvas takes over.
      const layout = layouts[Number(getComputedStyle(canvas).getPropertyValue("--scene-index"))];
      if (layout === undefined || layout === current) return undefined;

      current = layout;
      return scene(layout, section);
    });

    return Component.noop;
  }),
);

/** The dithered art behind a section. It holds still for people who ask for less motion. */
export const Backdrop = <M>(h: Html.H<M>) =>
  h.div.class("backdrop").attr("aria-hidden", "true").children(h.canvas.onMount(DrawBackdrop()));
