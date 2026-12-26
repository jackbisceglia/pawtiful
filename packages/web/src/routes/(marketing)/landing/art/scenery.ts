import { Array } from "effect";

import { at, clamp, EMPTY, random, shade, threshold, type Ramp, type Shape } from "../../../../lib/art/dither.js";
import { Winter as palette } from "../../../../lib/art/palettes.js";

type Puff = { readonly x: number; readonly y: number; readonly radius: number; readonly depth: number };

const dice = (seed: number) => {
  let roll = 0;
  return () => random(seed, (roll += 1));
};

/** Draws overlapping balls lit from the upper left, cropped to their bounds and to a flat `base`. */
const lump = (puffs: readonly Puff[], grain: number, base = Infinity): Shape => {
  const left = Math.min(...Array.map(puffs, ({ x, radius }) => x - radius)) - 1;
  const top = Math.min(...Array.map(puffs, ({ y, radius }) => y - radius)) - 1;
  const width = Math.ceil(Math.max(...Array.map(puffs, ({ x, radius }) => x + radius)) - left) + 1;
  const height = Math.ceil(Math.min(base, Math.max(...Array.map(puffs, ({ y, radius }) => y + radius))) - top) + 1;
  const tones = new Float32Array(width * height).fill(EMPTY);
  const nearest = new Float32Array(width * height).fill(-Infinity);

  for (const puff of puffs) {
    const cx = puff.x - left;
    const cy = puff.y - top;
    for (let y = Math.max(0, Math.floor(cy - puff.radius)); y < Math.min(height, cy + puff.radius); y++) {
      for (let x = Math.max(0, Math.floor(cx - puff.radius)); x < Math.min(width, cx + puff.radius); x++) {
        const dx = (x - cx) / puff.radius;
        const dy = (y - cy) / puff.radius;
        const reach = dx * dx + dy * dy;
        if (reach > 1) continue;
        const facing = Math.sqrt(1 - reach);
        const depth = puff.depth + facing * puff.radius;
        const i = y * width + x;
        if (depth < at(nearest, i)) continue;
        nearest[i] = depth;
        tones[i] = clamp(0.42 - 0.3 * dx - 0.5 * dy + 0.12 * facing + (random(x, y) - 0.5) * grain);
      }
    }
  }
  return { width, height, tones };
};

/** A clump of distant woods: heaps of foliage, each budding smaller ones along its top. */
export const Woods = (seed: number, width: number, height: number): Shape => {
  const heaps = 4;
  const roll = dice(seed);
  const puffs = Array.flatMap(Array.range(0, heaps - 1), (i): readonly Puff[] => {
    const across = (i + 0.5) / heaps;
    const rise = 0.78 + 0.22 * Math.sin(Math.PI * across);
    const radius = Math.max(2, rise * height * 0.42 * (0.75 + roll() * 0.5));
    const x = width * (0.1 + 0.8 * across);
    const y = height - rise * height * 0.55;
    const buds = Array.flatMap(Array.range(0, 6), (k): readonly Puff[] => {
      const angle = Math.PI * (1.03 + (k / 6) * 0.95 + (roll() - 0.5) * 0.25);
      const bud = {
        x: x + Math.cos(angle) * radius * 0.82,
        y: y + Math.sin(angle) * radius * 0.82,
        radius: radius * (0.34 + roll() * 0.26),
        depth: radius * (0.35 + roll() * 0.3),
      };
      const crumbs = Array.map(Array.range(0, 2), (): Puff => {
        const turn = angle + (roll() - 0.5) * 1.9;
        return {
          x: bud.x + Math.cos(turn) * bud.radius * 0.85,
          y: bud.y + Math.sin(turn) * bud.radius * 0.85,
          radius: bud.radius * (0.35 + roll() * 0.3),
          depth: radius * (0.5 + roll() * 0.3),
        };
      });
      return [bud, ...crumbs];
    });
    // Uneven depths, so neighboring heaps meet along a curve instead of a straight line.
    return [{ x, y, radius, depth: radius * 0.6 * roll() }, ...buds];
  });
  return lump(puffs, 0.1, height);
};

/** A white pine: ragged tiers of needles around a straight trunk. */
export const Pine = (seed: number, width: number, height: number): Shape => {
  const w = Math.round(width);
  const h = Math.round(height);
  const tones = new Float32Array(w * h).fill(EMPTY);
  const tier = Math.max(3, Math.round(h / 7));
  for (let y = 0; y < h; y++) {
    const within = (y % tier) / tier;
    const reach = (w / 2) * (0.12 + 0.88 * (y / h)) * (0.62 + 0.38 * within) + (random(seed, y) - 0.5) * 2;
    for (let x = 0; x < w; x++) {
      const dx = x - w / 2;
      if (Math.abs(dx) > reach) continue;
      tones[y * w + x] = clamp(0.95 - within * 0.75 - (dx / w) * 0.5 + (random(x, y) - 0.5) * 0.25);
    }
  }
  return { width: w, height: h, tones };
};

/** A tree in winter: a trunk that keeps splitting into thinner branches. */
export const BareTree = (seed: number, size: number): Shape => {
  const roll = dice(seed);
  const width = Math.ceil(size * 1.5);
  const height = Math.ceil(size * 1.25);
  const tones = new Float32Array(width * height).fill(EMPTY);
  const grow = (x: number, y: number, angle: number, length: number, thick: number) => {
    const steps = Math.ceil(length);
    for (let step = 0; step <= steps; step++) {
      const cx = x + Math.cos(angle) * step;
      const cy = y + Math.sin(angle) * step;
      const half = thick * (1 - (0.3 * step) / steps);
      for (let dx = -half; dx <= half; dx++) {
        const px = Math.round(cx + dx);
        const py = Math.round(cy);
        if (px >= 0 && px < width && py >= 0 && py < height) tones[py * width + px] = 0.55 - 0.4 * (dx / (half + 0.5));
      }
    }
    if (length < Math.max(3, size * 0.075)) return;
    const forks = roll() > 0.55 ? 3 : 2;
    for (let i = 0; i < forks; i++) {
      const turn = ((i + 0.5) / forks - 0.5) * 1.5 + (roll() - 0.5) * 0.35;
      const reach = length * (0.66 + roll() * 0.16);
      grow(x + Math.cos(angle) * length, y + Math.sin(angle) * length, angle + turn, reach, thick * 0.55);
    }
  };
  grow(width / 2, height - 1, -Math.PI / 2, size * 0.27, size * 0.028);
  return { width, height, tones };
};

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

type Unit = (size: number) => number;
type Building = { readonly seed: number; readonly unit: Unit };

/** An attached brick rowhouse: a bowed front, a pale cornice and chimneys. */
export const Rowhouse = ({ seed, unit }: Building): Sprite => {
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
export const TripleDecker = ({ seed, unit }: Building): Sprite => {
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
export const Meetinghouse = (unit: Unit): Sprite => {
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
export const Trolley = (unit: Unit): Sprite => {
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
