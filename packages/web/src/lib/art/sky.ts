import { Array } from "effect";

import { at, clamp, EMPTY, noise, random, shade, smoothstep, threshold, type Ramp, type Shape } from "./dither.js";
import { Winter } from "./palettes.js";

/** Everything is in canvas pixels, which the page shows a few CSS pixels wide. */
export type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** A band of cloud: a size, where it starts, how high it sits, and how fast it drifts. */
export type CloudBand = {
  readonly seed: number;
  readonly width: number;
  readonly height: number;
  readonly x: number;
  readonly y: number;
  readonly speed: number;
};

export type SkyOptions = {
  readonly width: number;
  readonly height: number;
  /** The size of the clouds. */
  readonly scale: number;
  /** Where there are words. Nothing in the sky is drawn there. */
  readonly words: readonly Box[];
};

/** How open the sky is at each pixel, from 0 behind the words to 1 well away from them. */
export const Clearing = ({ width, height, scale, words }: SkyOptions) =>
  Float32Array.from({ length: width * height }, (_, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    return Math.min(
      1,
      ...Array.map(words, (box) => {
        const away = Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height));
        // Small text needs less room around it than the headline.
        return smoothstep(4, Math.min(26 * scale, 4 + box.height), away);
      }),
    );
  });

/** A long, thin bank of cloud. Its tone is also how solid it is, so its edges dissolve into dots. */
const Streak = (seed: number, width: number, height: number): Shape => {
  const w = Math.round(width);
  const h = Math.max(4, Math.round(height));
  const tones = Float32Array.from({ length: w * h }, (_, i) => {
    const x = i % w;
    const y = Math.floor(i / w);
    const wisps = noise(x * 0.045 + seed * 9, (y / h) * 5 + seed) * 0.65 + noise(x * 0.14, (y / h) * 9 + seed) * 0.35;
    const envelope = (1 - ((2 * x) / w - 1) ** 2) * (1 - ((2 * y) / h - 1) ** 2);
    const solid = clamp((wisps - 0.28) * 2.2) * Math.min(1, envelope * 1.6);
    return solid > 0.03 ? solid : EMPTY;
  });
  return { width: w, height: h, tones };
};

type CloudOptions = {
  readonly width: number;
  readonly height: number;
  readonly horizon: number;
  readonly scale: number;
  readonly clearing: Float32Array;
  readonly bands: readonly CloudBand[];
  readonly colors: Ramp;
};

/** Shapes the clouds once and returns a function that paints them as they drift. */
export const Clouds = ({ width, height, horizon, scale, clearing, bands, colors }: CloudOptions) => {
  const streaks = Array.map(bands, (band) => ({
    ...band,
    shape: Streak(band.seed, band.width * scale, band.height * scale),
  }));
  return (pixels: Uint32Array, seconds: number) => {
    for (const { shape, x: start, y: rise, speed } of streaks) {
      const lap = width * 1.3 + shape.width;
      const travelled = start * width + shape.width - speed * scale * seconds;
      const left = Math.floor((((travelled % lap) + lap) % lap) - shape.width);
      const top = Math.round(horizon * (1 - rise)) - shape.height;
      for (let y = Math.max(0, -top); y < Math.min(shape.height, height - top); y++) {
        for (let x = Math.max(0, -left); x < Math.min(shape.width, width - left); x++) {
          const solid = at(shape.tones, y * shape.width + x);
          const i = (top + y) * width + left + x;
          const cut = threshold(left + x, top + y);
          if (at(clearing, i) * solid > cut) pixels[i] = shade(colors, solid + 0.1 - (0.35 * y) / shape.height, cut);
        }
      }
    }
  };
};

type SnowOptions = {
  readonly width: number;
  readonly height: number;
  readonly clearing: Float32Array;
  /** The rows it shows against. White flakes would vanish on the pale part of a sky. */
  readonly top?: number;
  readonly bottom?: number;
};

/** Scatters snowflakes once and returns a function that paints them as they fall. */
export const Snow = ({ width, height, clearing, top = 0, bottom = height }: SnowOptions) => {
  const flakes = Array.makeBy(Math.round((width * height) / 420), (i) => ({
    x: random(i, 51) * width,
    y: random(i, 52) * height,
    fall: 5 + random(i, 53) * 5,
    phase: random(i, 54) * 6,
    color: Winter.flakes[Math.floor(random(i + 500, 4) * Winter.flakes.length)] ?? 0,
  }));

  return (pixels: Uint32Array, seconds: number) => {
    for (const { x: start, y: from, fall, phase, color } of flakes) {
      const y = Math.floor((from + seconds * fall) % height);
      const drift = start - seconds * 2 + Math.sin(seconds * 1.6 + phase) * 4;
      const i = y * width + Math.floor(((drift % width) + width) % width);
      if (at(clearing, i) > 0.35 && y >= top && y < bottom) pixels[i] = color;
    }
  };
};
