import { createCanvas } from "@napi-rs/canvas";
import { writeFile } from "node:fs/promises";

import { rasterize } from "../build/prerender.js";
import { at, EMPTY, shade, threshold, type Ramp, type Shape } from "../src/lib/art/dither.js";
import { Winter } from "../src/lib/art/palettes.js";
import { DogFigure } from "../src/routes/(marketing)/landing/art/dogs.js";

/** Large enough that a printer keeps the art pixels square. */
const scale = 10;

const doodle = DogFigure("doodle", 104, rasterize);
const terrier = DogFigure("terrier", 106, rasterize);
const meeting = doodle.body.width;
const width = meeting + terrier.body.width;
const height = terrier.body.height + 1;

const art = createCanvas(width, height);
const context = art.getContext("2d");
const frame = context.createImageData(width, height);
const pixels = new Uint32Array(frame.data.buffer);

const paint = (shape: Shape, left: number, top: number, colors: Ramp) => {
  shape.tones.forEach((tone, i) => {
    const x = left + (i % shape.width);
    const y = top + Math.floor(i / shape.width);
    if (tone !== EMPTY) pixels[y * width + x] = shade(colors, tone, threshold(x, y));
  });
};

/** Traces the inside edge, so a white coat shows on white paper. */
const outline = (shape: Shape, left: number, top: number, color: number) => {
  const inside = (x: number, y: number) =>
    x >= 0 && x < shape.width && y >= 0 && y < shape.height && at(shape.tones, y * shape.width + x) !== EMPTY;

  shape.tones.forEach((_, i) => {
    const x = i % shape.width;
    const y = Math.floor(i / shape.width);
    const edge = !(inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1));
    if (inside(x, y) && edge) pixels[(top + y) * width + left + x] = color;
  });
};

const feet = height - doodle.body.height;
paint(doodle.far, 0, feet, Winter.white);
paint(doodle.body, 0, feet, Winter.white);
outline(doodle.body, 0, feet, at(Winter.white, 0));
paint(doodle.collar, 0, feet, Winter.collar);

paint(terrier.far, meeting, 1, Winter.golden);
paint(terrier.body, meeting, 1, Winter.golden);
paint(terrier.collar, meeting, 1, Winter.collar);

context.putImageData(frame, 0, 0);

const image = createCanvas(width * scale, height * scale);
const print = image.getContext("2d");
print.imageSmoothingEnabled = false;
print.drawImage(art, 0, 0, image.width, image.height);
await writeFile(new URL("../src/features/flyer/dogs.png", import.meta.url), image.toBuffer("image/png"));
