import { Array } from "effect";

import { at, clamp, noise, ramp, random, shade, smoothstep, threshold } from "../../lib/art/dither.js";
import { Winter } from "../../lib/art/palettes.js";
import { Clearing, Clouds, type SkyOptions } from "../../lib/art/sky.js";

const EveningClouds = [
  { seed: 3, width: 210, height: 12, x: 0.6, y: 0.5, speed: 0.9 },
  { seed: 5, width: 230, height: 10, x: 0.95, y: 0.62, speed: 0.6 },
] as const;

// A sunset would draw attention away from the text and toward the horizon.
const Night = ramp("#1B2A5E", "#233678", "#29499A", "#3057B7", "#4A6FC4", "#6C8CD1", "#93A9DD", "#B5C4E8", "#D3DDF2");

/** Returns a sky painter that keeps white text legible down to `night` and fades to transparent below. */
export const DuskSky = ({ width, height, scale, words, night }: SkyOptions & {
  readonly night: number;
}) => {
  const clearing = Clearing({ width, height, scale, words });
  const clouds = Clouds({ width, height, horizon: Math.round(night * 1.8), scale, clearing, bands: EveningClouds, colors: Winter.cloud });

  const sky = Uint32Array.from({ length: width * height }, (_, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    const cut = threshold(x, y);
    const fade = clamp((y - night) / (height - 1 - night));
    // Noise keeps the first gaps from lining up in a row.
    const drift = (noise(x * 0.035, y * 0.09 + 7) - 0.5) * 0.16 * (1 - fade);
    const cover = 1 - smoothstep(0.24, 1, fade + drift);
    if (cover < 1 && cover <= cut) return 0;

    // Dark enough behind the words for white text to stay readable.
    const behind = 0.03 + 0.41 * Math.min(1, y / night) ** 1.5;
    const tone = behind + (1 - behind) * clamp(fade / 0.6);

    return shade(Night, tone + (noise(x * 0.03, y * 0.08) - 0.5) * 0.04 * (1 - fade), cut);
  });

  const flakes = Array.makeBy(Math.round((width * height) / 420), (i) => ({
    x: random(i, 51) * width,
    y: random(i, 52) * height,
    fall: 5 + random(i, 53) * 5,
    phase: random(i, 54) * 6,
    color: Winter.flakes[Math.floor(random(i + 500, 4) * Winter.flakes.length)] ?? 0,
  }));

  return (pixels: Uint32Array, seconds: number) => {
    pixels.set(sky);
    clouds(pixels, seconds);

    for (const { x: start, y: from, fall, phase, color } of flakes) {
      const y = Math.floor((from + seconds * fall) % height);
      const drift = start - seconds * 2 + Math.sin(seconds * 1.6 + phase) * 4;
      const i = y * width + Math.floor(((drift % width) + width) % width);
      if (at(clearing, i) > 0.35 && y < night * 1.4) pixels[i] = color;
    }
  };
};
