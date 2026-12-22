import { Array, Effect, Schema } from "effect";
import { Component, Mount } from "effect/ui";
import type { Html } from "effect/ui/html";

import { clamp } from "./dither.js";
import type { Breed } from "./outlines.js";
import type { Coat } from "./palettes.js";
import { Park, type PlacedDog } from "./scene.js";
import { DogFigure } from "./shapes.js";
import { FallSky, type Box } from "./sky.js";

const FRAMES_PER_SECOND = 12;

/** A dog in the hero: its left edge, its height, and its coat color. */
type Dog = { readonly breed: Breed; readonly x: number; readonly height: number; readonly coat: Coat };

/** The seated doodle and approaching terrier that meet in the hero. */
const Greeting: { readonly width: number; readonly dogs: readonly Dog[] } = {
  width: 675,
  dogs: [
    { breed: "doodle", x: 0, height: 372, coat: "white" },
    { breed: "terrier", x: 324, height: 382, coat: "golden" },
  ],
};

const Scene = Schema.Literals(["park", "sky"]);
type Scene = typeof Scene.Type;

/** How many CSS pixels wide one drawn pixel is. */
const pixelSize = (width: number) => (width < 600 ? 2 : width < 1800 ? 3 : 4);

type Frame = { readonly width: number; readonly height: number; readonly pixel: number; readonly words: readonly Box[] };

/** Fits the dogs to the space the page leaves for them, and the park to the dogs. */
const HeroPark = (stage: Box, { width, height, pixel, words }: Frame) => {
  const fit = stage.width / Greeting.width;
  return Park({
    width,
    height,
    ground: Math.round(clamp(stage.height * pixel * 0.346, 64, 140) / pixel),
    scale: (4 / pixel) * clamp((stage.height * pixel) / 359, 0.6, 1.2),
    words,
    dogs: Array.map(Greeting.dogs, ({ breed, x, height: size, coat }): PlacedDog => {
      const tall = Math.round(size * fit);
      return { shape: DogFigure(breed, tall), coat, x: stage.x + Math.round(x * fit), y: stage.y + stage.height - tall };
    }),
  });
};

/**
 * Draws a scene behind a section, at the size of the canvas's parent. The page marks words with
 * `data-backdrop="words"` and the space for the dogs with `data-backdrop="dogs"`, so CSS places both. */
const DrawBackdrop = Mount.make(
  "DrawBackdrop",
  { args: { scene: Scene } },
  Effect.fnUntraced(function* (canvas: HTMLCanvasElement, { scene }: { readonly scene: Scene }) {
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
        scene === "sky" || dogs === undefined
          ? FallSky({ width, height, scale: Math.min(width / 600, height / 85), words: boxes })
          : HeroPark(dogs, { width, height, pixel, words: boxes });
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

/** The dithered scene behind a section. It holds still for people who ask for less motion. */
export const Backdrop = <M>(h: Html.H<M>, scene: Scene) =>
  h.canvas.class("backdrop").attr("aria-hidden", "true").onMount(DrawBackdrop({ scene }));
