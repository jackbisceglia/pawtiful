import { at, clamp, noise, shade, threshold } from "./dither.js";
import { Night, Winter } from "./palettes.js";
import { Clearing, Snow, type SkyOptions } from "./sky.js";

/** Returns a night sky painter that keeps white text legible. `dawn`, from 0 to 1, brings up the sun. */
export const NightSky = ({ width, height, scale, words }: SkyOptions) => {
  const clearing = Clearing({ width, height, scale, words });
  const snow = Snow({ width, height, clearing });

  const tones = Float32Array.from({ length: width * height }, (_, i) => {
    const x = i % width;
    const y = Math.floor(i / width);

    return 0.03 + 0.38 * (y / height) ** 1.5 + (noise(x * 0.03, y * 0.08) - 0.5) * 0.08;
  });
  const sky = Uint32Array.from(tones, (tone, i) => shade(Night, tone, threshold(i % width, Math.floor(i / width))));

  const sun = { x: width * 0.6, across: Math.min(width * 0.4, height * 4.5), up: height * 1.05 };
  const sunrise = (pixels: Uint32Array, dawn: number) => {
    const horizon = height + sun.up * (1 - dawn);
    for (let y = Math.max(0, Math.floor(horizon - sun.up)); y < height; y++) {
      for (let x = Math.max(0, Math.floor(sun.x - sun.across)); x < Math.min(width, sun.x + sun.across); x++) {
        const i = y * width + x;
        const cut = threshold(x, y);
        const glow = clamp(1.2 * (1 - Math.hypot((x - sun.x) / sun.across, (y - horizon) / sun.up))) * at(clearing, i);
        if (glow > at(tones, i) + cut * 0.15) pixels[i] = shade(Winter.sky, glow, cut);
      }
    }
  };

  return (pixels: Uint32Array, seconds: number, dawn = 0) => {
    pixels.set(sky);
    if (dawn > 0) sunrise(pixels, dawn);
    snow(pixels, seconds);
  };
};
