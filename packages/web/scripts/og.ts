import { createCanvas, GlobalFonts, Path2D } from "@napi-rs/canvas";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

import { at, EMPTY, shade, threshold, type Ramp, type Shape } from "../src/lib/art/dither.js";
import { DogFigure, type Breed } from "../src/routes/(marketing)/landing/art/dogs.js";
import { Park } from "../src/routes/(marketing)/landing/art/hero.js";
import { Winter, type Coat } from "../src/lib/art/palettes.js";

const card = { width: 1200, height: 630 };
/** How many card pixels wide one art pixel is. Everything below is in art pixels until the wordmark. */
const pixel = 5;
const width = card.width / pixel;
const height = card.height / pixel;

/** Where the noses meet, far enough right to leave most of the card to the landscape. */
const meeting = { x: Math.round(width * 0.8), y: Math.round(height * 0.667) };

// DogFigure uses the browser canvas API to rasterize its silhouettes.
Object.assign(globalThis, { document: { createElement: () => createCanvas(1, 1) }, Path2D });

const art = createCanvas(width, height);
const scene = art.getContext("2d");
const frame = scene.createImageData(width, height);
const pixels = new Uint32Array(frame.data.buffer);

/** The stretch of park the card shows, starting at `left`. A park much wider than the card spreads its trees out. */
const park = { width: 1100, left: 190, ground: 13, scale: 0.75 };
// By this time the trolley has passed out of view.
const seconds = 60;
const backdrop = new Uint32Array(park.width * height);
Park({
  width: park.width,
  height,
  ground: park.ground,
  scale: park.scale,
  words: [{ x: park.left + 14, y: 13, width: 50, height: 12 }],
  dogs: [],
})(backdrop, seconds);
for (let y = 0; y < height; y++) {
  const start = y * park.width + park.left;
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

/** Draws a dog much taller than the card, placed so that only its head and shoulders show. */
const dog = (breed: Breed, coat: Coat, tall: number, left: number, top: number) => {
  const { far, body, collar } = DogFigure(breed, tall);
  const x = meeting.x + left;
  const y = meeting.y + top;
  paint(far, x, y, Winter[coat]);
  paint(body, x, y, Winter[coat]);
  paint(collar, x, y, Winter.collar);
};
// Paint the dogs over the finished park so no flakes land on their faces.
dog("doodle", "white", 118, -101, -20);
dog("terrier", "golden", 121, 3, -23);
scene.putImageData(frame, 0, 0);

const image = createCanvas(card.width, card.height);
const context = image.getContext("2d");
context.imageSmoothingEnabled = false;
context.drawImage(art, 0, 0, card.width, card.height);

const font = createRequire(import.meta.url).resolve(
  "@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2",
);
if (!GlobalFonts.registerFromPath(font, "Bricolage")) throw new Error("Missing Bricolage Grotesque");
context.fillStyle = "#FAFAF9";
context.font = "800 64px Bricolage";
context.letterSpacing = "-1.92px";
context.fillText("pawtiful", 72, 116);
await writeFile(new URL("../public/og.png", import.meta.url), image.toBuffer("image/png"));
