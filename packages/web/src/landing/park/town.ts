import { at, random, shade, threshold, type Ramp } from "./dither.js";
import type { Palette } from "./palettes.js";

/** A finished picture: one color per pixel, 0 where it's clear. */
export type Sprite = { readonly width: number; readonly height: number; readonly colors: Uint32Array };

const Easel = (width: number, height: number) => {
  const colors = new Uint32Array(width * height);
  const dot = (x: number, y: number, ramp: Ramp, tone: number) => {
    if (x >= 0 && x < width && y >= 0 && y < height) colors[y * width + x] = shade(ramp, tone, threshold(x, y));
  };
  const box = (x: number, y: number, w: number, h: number, ramp: Ramp, tone: number) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) dot(x + dx, y + dy, ramp, tone);
  };
  /** A triangle standing on its base row, `run` pixels wider on each side for every pixel down. */
  const peak = (middle: number, top: number, h: number, run: number, ramp: Ramp, tone: number) => {
    for (let dy = 0; dy < h; dy++) {
      const half = Math.round(dy * run);
      for (let dx = -half; dx <= half; dx++) dot(middle + dx, top + dy, ramp, dx > 0 ? tone - 0.35 : tone);
    }
  };
  return { box, dot, peak, sprite: { width, height, colors } satisfies Sprite };
};

type Building = { readonly palette: Palette; readonly seed: number; readonly unit: (size: number) => number };

/** An attached brick rowhouse: a bowed front, a pale cornice and chimneys. */
export const Rowhouse = ({ palette, seed, unit }: Building): Sprite => {
  const bays = 3;
  const bay = unit(4);
  const floor = unit(4.6);
  const floors = 3 + Math.round(random(seed, 1));
  const width = bays * bay + 1;
  const stack = unit(3);
  const height = stack + 2 + floors * floor + 1;
  const { box, sprite } = Easel(width, height);
  const lean = random(seed, 2) * 0.2;
  box(unit(1), 0, unit(2), stack, palette.brick, 0.35);
  box(width - unit(3), unit(1), unit(2), stack, palette.brick, 0.25);
  for (let x = 0; x < width; x++) {
    // The bow catches the light on its left and turns away on its right.
    box(x, stack + 2, 1, height, palette.brick, 0.75 + lean - 0.55 * (x / width));
  }
  box(0, stack, width, 2, palette.trim, 0.7);
  for (let level = 0; level < floors; level++) {
    for (let i = 0; i < bays; i++) {
      const x = 1 + i * bay + Math.floor((bay - unit(2)) / 2);
      const y = stack + 3 + level * floor;
      box(x, y, unit(2), unit(2.6), palette.window, random(seed + i, level) * 1.1 - 0.1);
      box(x, y + unit(2.6), unit(2), 1, palette.trim, 0.45);
    }
  }
  return sprite;
};

/** A triple-decker: three stacked apartments, each with its own front porch. */
export const TripleDecker = ({ palette, seed, unit }: Building): Sprite => {
  const siding = palette.clapboards[Math.floor(random(seed, 3) * palette.clapboards.length)] ?? palette.trim;
  const width = unit(14);
  const porch = unit(6);
  const floor = unit(5.4);
  const height = 2 + floor * 3;
  const { box, sprite } = Easel(width, height);
  box(1, 2, width - 2, height, siding, 0.72);
  box(0, 0, width, 2, palette.roof, 0.7);
  for (let level = 0; level < 3; level++) {
    const y = 2 + level * floor;
    box(1, y + 1, porch, floor - 1, siding, 0.12);
    box(unit(2), y + 2, unit(2), floor - 2, palette.window, random(seed, level + 5));
    box(0, y + floor - unit(1.6), porch + 1, 1, palette.trim, 0.9);
    box(0, y + floor - 1, porch + 1, 1, palette.trim, 0.65);
    box(0, y, 1, floor, palette.trim, 0.9);
    box(porch, y, 1, floor, palette.trim, 0.6);
    box(porch + unit(2), y + unit(1.4), unit(2), unit(2.6), palette.window, random(seed, level + 9));
    box(porch + unit(5), y + unit(1.4), unit(2), unit(2.6), palette.window, random(seed, level + 13));
  }
  return sprite;
};

/** A white meetinghouse with a clock, a belfry and a tall steeple. */
export const Meetinghouse = ({ palette, unit }: Building): Sprite => {
  const [white] = palette.clapboards;
  const nave = unit(22);
  const tower = unit(7);
  const spire = unit(26);
  const belfry = unit(8);
  const shaft = unit(22);
  const height = 3 + spire + belfry + shaft;
  const middle = Math.floor(nave / 2);
  const left = middle - Math.floor(tower / 2);
  const { box, dot, peak, sprite } = Easel(nave, height);
  const eaves = height - unit(12);

  peak(middle, eaves - unit(7), unit(7) + 1, nave / 2 / unit(7), palette.roof, 0.75);
  box(1, eaves, nave - 2, unit(12), white, 0.8);
  for (const x of [unit(2), nave - unit(4)]) box(x, eaves + unit(2), unit(2), unit(6), palette.window, 0.35);

  box(left, 3 + spire + belfry, tower, shaft, white, 0.98);
  box(left + Math.ceil(tower * 0.65), 3 + spire + belfry, Math.floor(tower * 0.35), shaft, white, 0.45);
  box(middle - unit(1), height - unit(5), unit(2), unit(5), palette.window, 0.1);
  box(middle - unit(1), 3 + spire + belfry + unit(3), unit(2.4), unit(2.4), palette.window, 0.2);
  box(left - 1, 3 + spire + belfry - 1, tower + 2, 1, palette.trim, 1);
  box(left + 1, 3 + spire, tower - 2, belfry - 1, white, 0.85);
  box(middle - unit(1), 3 + spire + unit(2), unit(2), belfry - unit(3), palette.window, 0.1);
  box(left, 3 + spire - 1, tower, 1, palette.trim, 1);
  peak(middle, 3, spire - 1, (tower / 2 - 1) / spire, white, 0.95);
  dot(middle, 0, palette.golden, 0.9);
  dot(middle, 1, palette.golden, 0.9);
  dot(middle - 1, 1, palette.golden, 0.9);
  dot(middle + 1, 1, palette.golden, 0.6);
  dot(middle, 2, palette.golden, 0.6);
  return sprite;
};

/** A two-car streetcar in the Green Line's colors. */
export const Trolley = ({ palette, unit }: Omit<Building, "seed">): Sprite => {
  const car = unit(27);
  const height = unit(10);
  const { box, sprite } = Easel(car * 2 + unit(2), height + unit(2));
  for (const x of [0, car + unit(2)]) {
    box(x + 1, 2, car - 2, 1, palette.trim, 0.6);
    box(x, 3, car, height - 3, palette.trolley, 0.75);
    box(x, 3 + unit(5), car, 1, palette.trim, 0.95);
    for (let pane = x + unit(2); pane + unit(2) < x + car; pane += unit(4)) {
      box(pane, 3 + unit(1), unit(3), unit(3), palette.window, 0.9);
    }
    for (const wheel of [x + unit(4), x + car - unit(8)]) box(wheel, height, unit(4), unit(1), palette.roof, 0);
  }
  box(car, unit(5), unit(2), unit(4), palette.roof, 0);
  // The pole that reaches up to the wire.
  box(unit(10), 0, unit(5), 1, palette.roof, 0);
  return sprite;
};

export const stamp = (
  target: Uint32Array,
  width: number,
  height: number,
  sprite: Sprite,
  left: number,
  top: number,
) => {
  for (let y = Math.max(0, -top); y < Math.min(sprite.height, height - top); y++) {
    for (let x = Math.max(0, -left); x < Math.min(sprite.width, width - left); x++) {
      const color = at(sprite.colors, y * sprite.width + x);
      if (color !== 0) target[(top + y) * width + left + x] = color;
    }
  }
};
