import { createCanvas, type Canvas } from "@napi-rs/canvas";

import { rasterize } from "../build/prerender.js";
import { at, EMPTY, shade, threshold, type Ramp, type Shape } from "../src/lib/art/dither.js";
import { Winter, type Coat } from "../src/lib/art/palettes.js";
import type { Box } from "../src/lib/art/sky.js";
import { DogFigure, type Breed } from "../src/routes/(marketing)/landing/art/dogs.js";
import { Park } from "../src/routes/(marketing)/landing/art/hero.js";

type GreetingOptions = {
  readonly width: number;
  readonly height: number;
  readonly park: { readonly left: number; readonly ground: number; readonly scale: number };
  readonly words: Box;
  readonly dogs: readonly {
    readonly breed: Breed;
    readonly coat: Coat;
    readonly tall: number;
    readonly x: number;
    readonly y: number;
  }[];
  readonly pixel: number;
};

// Much wider than the picture, so the trees spread out.
const PARK_WIDTH = 1100;
// The trolley has passed out of view by then.
const SECONDS = 60;

/** Draws two dogs meeting in the hero's park, close up. Sizes are in art pixels, each `pixel` image pixels wide. */
export const Greeting = ({ width, height, park, words, dogs, pixel }: GreetingOptions): Canvas => {
  const art = createCanvas(width, height);
  const scene = art.getContext("2d");
  const frame = scene.createImageData(width, height);
  const pixels = new Uint32Array(frame.data.buffer);

  const backdrop = new Uint32Array(PARK_WIDTH * height);
  Park({
    width: PARK_WIDTH,
    height,
    ground: park.ground,
    scale: park.scale,
    words: [{ ...words, x: park.left + words.x }],
    dogs: [],
  })(backdrop, SECONDS);
  for (let y = 0; y < height; y++) {
    const start = y * PARK_WIDTH + park.left;
    pixels.set(backdrop.subarray(start, start + width), y * width);
  }

  const paint = (shape: Shape, left: number, top: number, colors: Ramp) => {
    for (let i = 0; i < shape.tones.length; i++) {
      const tone = at(shape.tones, i);
      const x = left + (i % shape.width);
      const y = top + Math.floor(i / shape.width);
      if (tone === EMPTY || x < 0 || x >= width || y < 0 || y >= height) continue;
      pixels[y * width + x] = shade(colors, tone, threshold(x, y));
    }
  };

  // Paint the dogs over the finished park so no flakes land on their faces.
  for (const { breed, coat, tall, x, y } of dogs) {
    const { far, body, collar } = DogFigure(breed, tall, rasterize);
    paint(far, x, y, Winter[coat]);
    paint(body, x, y, Winter[coat]);
    paint(collar, x, y, Winter.collar);
  }
  scene.putImageData(frame, 0, 0);

  const image = createCanvas(width * pixel, height * pixel);
  const context = image.getContext("2d");
  context.imageSmoothingEnabled = false;
  context.drawImage(art, 0, 0, image.width, image.height);

  return image;
};
