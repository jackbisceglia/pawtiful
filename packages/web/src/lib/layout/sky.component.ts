import { Array, Effect } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import { animate } from "../art/animate.js";
import { DuskSky } from "../art/dusk.js";

// Reserve space for navigation that can arrive after the sky is drawn.
const Labels = ".account__header:has(> nav:last-child), .account__home, .account__tab, .profile__trigger, .page__head > :not(.sky, .page__title), .page__title > .h1, .page__action .btn";

const DrawSky = Mount.make(
  "DrawSky",
  {},
  Effect.fnUntraced(function* (canvas: HTMLCanvasElement) {
    let size = "";

    yield* animate(canvas, () => {
      const box = canvas.getBoundingClientRect();
      const next = `${String(box.width)} ${String(box.height)}`;
      if (next === size || box.width === 0) return undefined;
      size = next;

      // Finer pixels than the landing page's, because this short sky has fewer rows to fade over.
      const phone = box.width < 600;
      const pixel = box.width < 1800 ? 2 : 3;
      const scale = (4 / pixel) * (phone ? 0.6 : 0.9);
      const width = Math.ceil(box.width / pixel);
      const height = Math.ceil(box.height / pixel);

      const head = canvas.closest(".page__head")?.getBoundingClientRect();
      const night = Math.round(((head?.bottom ?? box.bottom) - box.y) / pixel);

      const words = Array.filter(
        Array.map(Array.fromIterable(canvas.closest(".account")?.querySelectorAll(Labels) ?? []), (label) => {
          const rect = label.getBoundingClientRect();

          return {
            x: Math.round((rect.x - box.x) / pixel),
            y: Math.round((rect.y - box.y) / pixel),
            width: Math.round(rect.width / pixel),
            height: Math.round(rect.height / pixel),
          };
        }),
        // Phones move the tabs to the bottom of the screen.
        (word) => word.width > 0 && word.y + word.height < height,
      );

      return { width, height, draw: DuskSky({ width, height, scale, words, night }) };
    });

    return Component.noop;
  }),
);

export const Sky = <M>(h: Html.H<M>) =>
  h.div.class("sky").attr("aria-hidden", "true").children(
    h.div.class("sky__edge"),
    h.canvas.onMount(DrawSky()),
  );
