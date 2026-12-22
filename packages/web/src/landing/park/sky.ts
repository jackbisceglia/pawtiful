import { Array } from "effect";

import { at, clamp, noise, random, shade, smoothstep, threshold, type Ramp } from "./dither.js";
import { Fall } from "./palettes.js";
import { Streak } from "./shapes.js";

/** Everything is in canvas pixels, which the page shows a few CSS pixels wide. */
export type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** A band of cloud: a size, where it starts, how high it sits, and how fast it drifts. */
type CloudBand = {
  readonly seed: number;
  readonly width: number;
  readonly height: number;
  readonly x: number;
  readonly y: number;
  readonly speed: number;
};

type SkyOptions = {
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

const FallClouds: readonly CloudBand[] = [
  { seed: 3, width: 230, height: 26, x: 0.23, y: 0.5, speed: 0.9 },
  { seed: 5, width: 170, height: 18, x: 0.66, y: 0.66, speed: 0.6 },
];

/** The pixels of a leaf, along its length and across it. The near one has a stem. */
const FarLeaf = [[0, 0], [1, 0]] as const;
const NearLeaf = [[0, 0], [1, 0], [2, 0], [1, -1], [2, -1], [1, 1], [3, 1]] as const;

/** A blue October sky with leaves coming down and geese passing through. */
export const FallSky = ({ width, height, scale, words }: SkyOptions) => {
  const clearing = Clearing({ width, height, scale, words });
  const clouds = Clouds({ width, height, horizon: height, scale, clearing, bands: FallClouds, colors: Fall.cloud });
  const sky = Uint32Array.from({ length: width * height }, (_, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    return shade(Fall.sky, 0.04 + 0.92 * (y / height) + (noise(x * 0.03, y * 0.08) - 0.5) * 0.12, threshold(x, y));
  });
  const leaves = Array.makeBy(Math.round((width * height) / 800), (i) => ({
    x: random(i, 51) * width,
    y: random(i, 52) * height,
    fall: 6 + random(i, 53) * 5,
    phase: random(i, 54) * 6,
    near: random(i, 55) > 0.6,
    color: Fall.leaves[Math.floor(random(i, 4) * Fall.leaves.length)] ?? 0,
  }));

  return (pixels: Uint32Array, seconds: number) => {
    /** Draws something in the air, unless it would pass behind the words. */
    const airy = (x: number, y: number, color: number) => {
      if (x >= 0 && x < width && y >= 0 && y < height && at(clearing, y * width + x) > 0.35) pixels[y * width + x] = color;
    };
    pixels.set(sky);
    clouds(pixels, seconds);

    // Geese heading south in a V, each beating its wings in its own time.
    const lead = width + 10 - ((width * 0.48 + seconds * 5) % (width + 60));
    const flock = Array.map(Array.range(-4, 5), (i) => ({
      x: Math.round(lead + Math.abs(i) * 7 + (i > 0 ? 2 : 0)),
      y: Math.round(height * 0.42 + i * 2.6 + Math.sin(seconds * 0.8 + i) * 0.8),
      lift: Math.sin(seconds * 7 + i * 1.7) > 0 ? -1 : 1,
    }));
    // They fade together near the words, so the V never breaks up.
    const near = Array.filter(flock, ({ x }) => x >= 0 && x < width);
    const faint = Math.min(1, ...Array.map(near, ({ x, y }) => at(clearing, clamp(y, 0, height - 1) * width + x)));
    const feather = (x: number, y: number) => {
      if (faint > threshold(x, y)) airy(x, y, Fall.bird);
    };
    for (const { x, y, lift } of flock) {
      for (const dx of [-1, 0, 1]) feather(x + dx, y);
      feather(x - 2, y + lift);
      feather(x + 2, y + lift);
      feather(x + 3, y + lift * 2);
    }

    for (const { x: start, y: from, fall, phase, near: large, color } of leaves) {
      const y = Math.floor((from + seconds * fall) % height);
      const drift = start - seconds * 6 + Math.sin(seconds * 1.6 + phase) * 4;
      const x = Math.floor(((drift % width) + width) % width);
      // A leaf turns as it falls: flat, then on edge.
      const [across, down] = Math.sin(seconds * 5 + phase) > 0 ? [1, 0] : [0, 1];
      for (const [along, over] of large ? NearLeaf : FarLeaf) {
        airy(x + along * across + over * down, y + along * down + over * across, color);
      }
    }
  };
};
