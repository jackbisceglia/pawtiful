import { Array } from "effect";

import { at, clamp, noise, random } from "./dither.js";
import { OUTLINE_HEIGHT, Outlines, type Breed } from "./outlines.js";

/** A lit shape: a tone from 0 to 1 per pixel, or `EMPTY` outside it. */
export type Shape = {
  readonly width: number;
  readonly height: number;
  readonly tones: Float32Array;
};
export const EMPTY = -1;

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

/** A long, thin bank of cloud. Its tone is also how solid it is, so its edges dissolve into dots. */
export const Streak = (seed: number, width: number, height: number): Shape => {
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

/** Blurs a mask into a rounded height map: three box blurs come close to a Gaussian. */
const inflate = (mask: Float32Array, width: number, height: number, radius: number) => {
  let from = mask;
  for (let pass = 0; pass < 6; pass++) {
    const to = new Float32Array(mask.length);
    const [stepX, stepY] = pass % 2 === 0 ? [1, 0] : [0, 1];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = x + k * stepX;
          // Below the paws counts as more dog, so the light doesn't round off the feet.
          const sy = Math.min(height - 1, y + k * stepY);
          if (sx >= 0 && sx < width && sy >= 0) sum += at(from, sy * width + sx);
        }
        to[y * width + x] = sum / (2 * radius + 1);
      }
    }
    from = to;
  }
  return from;
};

export type DogShape = { readonly far: Shape; readonly body: Shape; readonly collar: Shape };

/** A dog at `height` pixels tall, given volume by lighting a blurred copy of its outline. */
export const DogFigure = (breed: Breed, height: number): DogShape => {
  const outline = Outlines[breed];
  const width = Math.max(1, Math.round((outline.width / OUTLINE_HEIGHT) * height));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const cover = (path: string) => {
    if (context === null) return new Float32Array(width * height);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    context.scale(width / outline.width, height / OUTLINE_HEIGHT);
    context.fill(new Path2D(path));
    const { data } = context.getImageData(0, 0, width, height);
    return Float32Array.from({ length: width * height }, (_, i) => ((data[i * 4 + 3] ?? 0) > 127 ? 1 : 0));
  };

  const radius = Math.max(2, Math.round(height / 22));
  const light = (mask: Float32Array) => {
    const relief = inflate(mask, width, height, radius);
    const reliefAt = (x: number, y: number) => at(relief, clamp(y, 0, height - 1) * width + clamp(x, 0, width - 1));
    return Float32Array.from(mask, (_, i) => {
      const x = i % width;
      const y = Math.floor(i / width);
      const slopeX = (reliefAt(x + 1, y) - reliefAt(x - 1, y)) * radius;
      const slopeY = (reliefAt(x, y + 1) - reliefAt(x, y - 1)) * radius;
      return clamp(0.34 + slopeX * 0.75 + slopeY * 0.95 + (noise(x * 0.35, y * 0.14) - 0.5) * 0.2);
    });
  };
  const cut = (mask: Float32Array, tones: Float32Array): Shape => ({
    width,
    height,
    tones: tones.map((tone, i) => (at(mask, i) === 1 ? tone : EMPTY)),
  });

  const far = cover(outline.far);
  const body = cover(outline.body);
  const coat = light(body);
  return {
    // The body shades the far legs, which sets them apart from the near ones.
    far: cut(far, light(far).map((tone) => tone * 0.42)),
    body: cut(body, coat),
    collar: cut(cover(outline.collar), coat),
  };
};
