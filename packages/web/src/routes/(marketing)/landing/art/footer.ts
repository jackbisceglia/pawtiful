import { Array } from "effect";

import { at, clamp, noise, random, shade, threshold } from "../../../../lib/art/dither.js";
import { Fall } from "../../../../lib/art/palettes.js";
import { Clearing, Clouds, type CloudBand, type SkyOptions } from "../../../../lib/art/sky.js";

const FallClouds: readonly CloudBand[] = [
  { seed: 3, width: 230, height: 26, x: 0.23, y: 0.5, speed: 0.9 },
  { seed: 5, width: 170, height: 18, x: 0.66, y: 0.66, speed: 0.6 },
];

/** The pixels of a leaf, along its length and across it. The near one has a stem. */
const FarLeaf = [[0, 0], [1, 0]] as const;
const NearLeaf = [[0, 0], [1, 0], [2, 0], [1, -1], [2, -1], [1, 1], [3, 1]] as const;

/** A blue October sky with leaves coming down and geese passing through. */
export const FooterSky = ({ width, height, scale, words }: SkyOptions) => {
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
