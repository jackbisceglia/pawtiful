import { at, clamp, noise, shade, smoothstep, threshold } from "./dither.js";
import { Night, Winter } from "./palettes.js";
import { Clearing, Snow, type SkyOptions } from "./sky.js";

/** Returns a painter for a page that ends in night: clear at the top, dark after `fade` rows. `dawn`, from 0 to 1, brings up the sun. */
export const NightfallSky = ({ width, height, scale, words, fade }: SkyOptions & { readonly fade: number }) => {
  const clearing = Clearing({ width, height, scale, words });
  const snow = Snow({ width, height, clearing, top: fade * 0.6 });

  /** How far into the night a pixel is, with noise so that the fade isn't in straight bands. */
  const depth = (x: number, y: number) => y / fade + (noise(x * 0.035, y * 0.09 + 7) - 0.5) * 0.12;

  const tones = Float32Array.from({ length: width * height }, (_, i) => {
    const x = i % width;
    const y = Math.floor(i / width);

    return 1 - smoothstep(0.15, 1, depth(x, y));
  });
  const sky = Uint32Array.from(tones, (tone, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    const cut = threshold(x, y);
    const cover = smoothstep(0, 0.58, depth(x, y));

    return cover > cut ? shade(Night, tone, cut) : 0;
  });

  const sun = { x: width * 0.6, across: Math.min(width * 0.4, fade * 4), up: fade };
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
