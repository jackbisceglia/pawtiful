import { clamp, noise, shade, smoothstep, threshold } from "./dither.js";
import { Night, Winter } from "./palettes.js";
import { Clearing, Clouds, Snow, type SkyOptions } from "./sky.js";

const EveningClouds = [
  { seed: 3, width: 210, height: 12, x: 0.6, y: 0.5, speed: 0.9 },
  { seed: 5, width: 230, height: 10, x: 0.95, y: 0.62, speed: 0.6 },
] as const;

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

  const snow = Snow({ width, height, clearing, bottom: night * 1.4 });

  return (pixels: Uint32Array, seconds: number) => {
    pixels.set(sky);
    clouds(pixels, seconds);
    snow(pixels, seconds);
  };
};
