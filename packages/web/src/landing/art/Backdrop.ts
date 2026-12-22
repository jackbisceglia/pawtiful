import { Array, Effect } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import { FooterSky } from "./footer.js";
import { HeroPark } from "./hero.js";

const FRAMES_PER_SECOND = 12;

/** How many CSS pixels wide one drawn pixel is. */
const pixelSize = (width: number) => (width < 600 ? 2 : width < 1800 ? 3 : 4);

/**
 * Draws behind the canvas's parent. The page marks words with `data-backdrop="words"` and the space for the
 * dogs with `data-backdrop="dogs"`, so CSS places both. A section without dogs gets the footer's sky. */
const DrawBackdrop = Mount.make(
  "DrawBackdrop",
  {},
  Effect.fnUntraced(function* (canvas: HTMLCanvasElement) {
    const section = canvas.parentElement;
    // The header's words lie over the hero without being inside it, so look through the whole page.
    const words = [...document.querySelectorAll('[data-backdrop="words"]')];
    const stage = section?.querySelector('[data-backdrop="dogs"]');
    const context = canvas.getContext("2d");
    if (section === null || context === null) return Component.noop;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let paint: ((seconds: number) => void) | undefined;
    let frame = 0;
    let seconds = 0;
    let last = 0;
    let visible = false;

    const plan = () => {
      const area = section.getBoundingClientRect();
      const pixel = pixelSize(area.width);
      const width = Math.ceil(area.width / pixel);
      const height = Math.ceil(area.height / pixel);
      const place = (element: Element) => {
        const box = element.getBoundingClientRect();
        return {
          x: Math.round((box.x - area.x) / pixel),
          y: Math.round((box.y - area.y) / pixel),
          width: Math.round(box.width / pixel),
          height: Math.round(box.height / pixel),
        };
      };
      const dogs = stage == null ? undefined : place(stage);
      // Nothing can be drawn before the page has a layout. The resize observer plans again once it does.
      if (width === 0 || height === 0 || dogs?.width === 0) return;
      const boxes = Array.map(words, place);
      const draw =
        dogs === undefined
          ? FooterSky({ width, height, scale: Math.min(width / 600, height / 85), words: boxes })
          : HeroPark({ width, height, pixel, words: boxes, stage: dogs });
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${String(width * pixel)}px`;
      canvas.style.height = `${String(height * pixel)}px`;
      const image = context.createImageData(width, height);
      const pixels = new Uint32Array(image.data.buffer);
      paint = (seconds) => {
        draw(pixels, seconds);
        context.putImageData(image, 0, 0);
      };
      paint(seconds);
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < 1000 / FRAMES_PER_SECOND) return;
      // Cap the step so the clouds don't jump after the tab was in the background.
      seconds += Math.min(0.2, (now - last) / 1000);
      last = now;
      paint?.(seconds);
    };
    const play = () => {
      cancelAnimationFrame(frame);
      if (visible && !still.matches) frame = requestAnimationFrame(tick);
    };

    const resizes = new ResizeObserver(plan);
    const sightings = new IntersectionObserver((entries) => {
      visible = entries.at(-1)?.isIntersecting === true;
      play();
    });
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        resizes.observe(section);
        for (const box of words) resizes.observe(box);
        sightings.observe(canvas);
        still.addEventListener("change", play);
      }),
      () =>
        Effect.sync(() => {
          resizes.disconnect();
          sightings.disconnect();
          still.removeEventListener("change", play);
          cancelAnimationFrame(frame);
        }),
    );
    return Component.noop;
  }),
);

/** The dithered art behind a section. It holds still for people who ask for less motion. */
export const Backdrop = <M>(h: Html.H<M>) =>
  h.canvas.class("backdrop").attr("aria-hidden", "true").onMount(DrawBackdrop());
