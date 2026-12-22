/** Colors from dark to light, packed the way ImageData stores a pixel. */
export type Ramp = Uint32Array;

export const pack = (hex: string) => {
  const rgb = Number.parseInt(hex.slice(1), 16);
  return ((0xff << 24) | ((rgb & 0xff) << 16) | (rgb & 0xff00) | (rgb >> 16)) >>> 0;
};
export const ramp = (...colors: readonly string[]): Ramp => Uint32Array.from(colors, pack);

/** Reads a buffer the caller has already bounds-checked. */
export const at = (buffer: Float32Array | Uint8Array | Uint32Array, index: number) => buffer[index] ?? 0;

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const smoothstep = (from: number, to: number, value: number) => {
  const x = clamp((value - from) / (to - from));
  return x * x * (3 - 2 * x);
};

/** An 8×8 Bayer matrix: the threshold that turns a smooth tone into a pattern of two colors. */
const Bayer = Float32Array.from({ length: 64 }, (_, i) => {
  const x = i & 7;
  const y = i >> 3;
  const bit = (n: number) => (((x >> n) & 1) ^ ((y >> n) & 1)) * 2 + ((y >> n) & 1);
  return (bit(0) * 16 + bit(1) * 4 + bit(2) + 0.5) / 64;
});
export const threshold = (x: number, y: number) => at(Bayer, (y & 7) * 8 + (x & 7));

export const shade = (colors: Ramp, tone: number, cut: number) =>
  at(colors, clamp(Math.floor(tone * (colors.length - 1) + cut), 0, colors.length - 1));

/** A repeatable random number from 0 to 1 for a pair of integers. */
export const random = (x: number, y: number) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Smooth random values: `random` at whole numbers, eased in between. */
export const noise = (x: number, y: number) => {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const u = smoothstep(0, 1, x - left);
  const v = smoothstep(0, 1, y - top);
  const a = random(left, top);
  const b = random(left + 1, top);
  const c = random(left, top + 1);
  const d = random(left + 1, top + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

/** A lit shape: a tone from 0 to 1 per pixel, or `EMPTY` outside it. */
export type Shape = {
  readonly width: number;
  readonly height: number;
  readonly tones: Float32Array;
};
export const EMPTY = -1;
