import { Array, Match } from "effect";

import { at, clamp, EMPTY, noise, random, shade, threshold, type Ramp, type Shape } from "../../../../lib/art/dither.js";
import { Winter as palette, type Coat } from "../../../../lib/art/palettes.js";
import { Clearing, Clouds, type Box } from "../../../../lib/art/sky.js";
import { DogFigure, type Breed, type DogShape, type Rasterizer } from "./dogs.js";
import { BareTree, Meetinghouse, Pine, Rowhouse, stamp, TripleDecker, Trolley, Woods, type Sprite } from "./scenery.js";

type PlacedDog = { readonly shape: DogShape; readonly coat: Coat; readonly x: number; readonly y: number };

/** Everything is in canvas pixels, which the page shows a few CSS pixels wide. */
type ParkOptions = {
  readonly width: number;
  readonly height: number;
  /** How deep the snow is, up from the bottom edge. */
  readonly ground: number;
  /** The size of trees and buildings. */
  readonly scale: number;
  /** Where there are words. Nothing in the sky is drawn there. */
  readonly words: readonly Box[];
  readonly dogs: readonly PlacedDog[];
};

const DuskClouds = [
  { seed: 3, width: 210, height: 15, x: 0.55, y: 0.34, speed: 0.9 },
  { seed: 8, width: 150, height: 9, x: 0.72, y: 0.52, speed: 1.2 },
  { seed: 5, width: 260, height: 12, x: 0.05, y: 0.12, speed: 0.6 },
  { seed: 11, width: 190, height: 10, x: 0.95, y: 0.2, speed: 0.6 },
] as const;

/** Trees beside the wall: how far across, their size, and what they are. */
const Trees = [
  { x: 0.015, size: 1.15, kind: "bare" },
  { x: 0.1, size: 0.62, kind: "bare" },
  { x: 0.255, size: 0.72, kind: "pine" },
  { x: 0.35, size: 0.7, kind: "bare" },
  { x: 0.665, size: 0.72, kind: "bare" },
  { x: 1, size: 1.75, kind: "bare" },
] as const;

/** Plans the park at dusk after the first snow, once, and returns a function that paints it as it looks after some seconds. */
export const Park = ({ width, height, ground, scale, words, dogs }: ParkOptions) => {
  const size = width * height;
  const horizon = height - ground;
  const unit = (length: number) => Math.max(1, Math.round(length * scale));
  const hill = (x: number) => horizon + Math.round(3 * Math.sin(x * 0.011 + 0.6) + 1.5 * Math.sin(x * 0.031));
  const wind = (x: number, y: number, seconds: number) => noise(x * 0.022 + seconds * 0.55, y * 0.07 + seconds * 0.05);

  const sky = new Uint32Array(size);
  const visible = Array.filter(words, (box) => box.y < height && box.y + box.height > 0);
  const clearing = Clearing({ width, height, scale, words: visible });
  // The sky stays deep behind the words and starts to glow halfway down them.
  const pale = Math.min(Math.max(0, ...Array.map(visible, (box) => box.y + box.height * 0.5)), horizon * 0.8);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const glow = Math.max(0, (y - pale) / (horizon - pale)) ** 0.95;
      const tone = 0.06 + 0.1 * (y / horizon) + 0.84 * glow + (noise(x * 0.03, y * 0.08) - 0.5) * 0.07;
      sky[i] = shade(palette.sky, tone, threshold(x, y));
    }
  }

  // The town stands on a rise behind the streetcar, so its roofs clear the wall.
  const town = new Uint32Array(size);
  const build = (sprite: Sprite, left: number) => {
    stamp(town, width, height, sprite, Math.round(left), hill(left + sprite.width / 2) - sprite.height - unit(5));
  };

  const meetinghouse = Meetinghouse((length) => unit(length * 0.85));
  // The steeple stands past the last dog, or over the first dog's back where there's no room, as on a phone.
  const past = Math.max(0, ...Array.map(dogs, ({ shape, x }) => x + shape.body.width)) + unit(4);
  const steeple =
    past + meetinghouse.width < width ? past : Math.max(4, (dogs[0]?.x ?? width * 0.4) - meetinghouse.width * 0.62);

  for (let x = -unit(6), i = 0; x < width; i++) {
    const seed = i * 7 + 5;
    const row = random(seed, 4) > 0.3;
    const sprite = row ? Rowhouse({ seed, unit }) : TripleDecker({ seed, unit });
    const clear = x > steeple + meetinghouse.width || x + sprite.width < steeple;
    if (clear) build(sprite, x);
    x += sprite.width + (row && random(seed, 6) > 0.35 ? 0 : unit(3 + random(seed, 8) * 12));
  }
  build(meetinghouse, steeple);

  const trolley = Trolley(unit);
  const track = horizon - unit(4);

  const ramps: Ramp[] = [];
  const layer = (ramp: Ramp) => {
    ramps.push(ramp);
    return ramps.length;
  };

  const land = new Uint8Array(size);
  const tones = new Float32Array(size);
  const plot = (x: number, y: number, what: number, tone: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    land[y * width + x] = what;
    tones[y * width + x] = tone;
  };

  const plant = (shape: Shape, left: number, top: number, what: number) => {
    for (let y = 0; y < shape.height; y++) {
      for (let x = 0; x < shape.width; x++) {
        const tone = at(shape.tones, y * shape.width + x);
        if (tone !== EMPTY) plot(left + x, top + y, what, tone);
      }
    }
  };

  // A wooded ridge closes the view behind the roofs.
  const ridge = new Uint32Array(size);
  for (let i = 0, x = -30 * scale; x < width; i++) {
    const wide = Math.round((40 + random(i, 3) * 40) * scale);
    const shape = Woods(300 + i, wide, (13 + random(i, 4) * 11) * scale);
    const left = Math.round(x);
    const top = hill(x + wide / 2) - shape.height + 2;
    for (let y = 0; y < shape.height; y++) {
      for (let dx = 0; dx < shape.width; dx++) {
        const tone = at(shape.tones, y * shape.width + dx);
        const px = left + dx;
        if (tone === EMPTY || px < 0 || px >= width) continue;
        ridge[(top + y) * width + px] = shade(palette.ridge, tone, threshold(px, top + y));
      }
    }
    x += wide * 0.5;
  }

  const snow = layer(palette.ground);
  const wall = layer(palette.wall);
  const bark = layer(palette.bark);
  const needles = layer(palette.pine);

  for (let x = 0; x < width; x++) {
    const top = hill(x);
    for (let y = top; y < height; y++) {
      const depth = (y - top) / ground;
      plot(x, y, snow, 0.86 - 0.3 * depth + (noise(x * 0.05, y * 0.22) - 0.5) * 0.45);
    }
  }

  // A dry fieldstone wall. Each pixel joins the nearest of a scattering of stones, and the gaps between stay dark.
  const stoneWide = Math.max(4, unit(5));
  const stoneTall = Math.max(3, unit(3));
  const courses = 3;
  for (let x = 0; x < width; x++) {
    for (let up = 0; up < courses * stoneTall; up++) {
      const column = Math.floor(x / stoneWide);
      const course = Math.floor(up / stoneTall);
      let nearest = Infinity;
      let second = Infinity;
      let stone = 0;
      let lit = 0;
      for (let row = course - 1; row <= course + 1; row++) {
        for (let near = column - 2; near <= column + 2; near++) {
          const dx = (x - (near + 0.5 * (row & 1) + random(near, row + 60) * 0.7) * stoneWide) / stoneWide;
          const dy = (up - (row + 0.25 + random(near, row + 70) * 0.5) * stoneTall) / stoneTall;
          const far = Math.hypot(dx, dy);
          if (far < nearest) {
            second = nearest;
            nearest = far;
            stone = random(near, row + 80);
            lit = dy * 0.4 - dx * 0.25;
          } else second = Math.min(second, far);
        }
      }
      // The top course is uneven, as if some stones had shifted.
      if (up > (courses - 1) * stoneTall + stone * stoneTall) continue;
      const gap = second - nearest < 0.16;
      const capped = up > (courses - 1) * stoneTall - 1;
      plot(x, hill(x) - up, wall, capped ? 1 : gap ? 0.05 : 0.3 + stone * 0.4 + lit);
    }
  }

  for (const tree of Trees) {
    const x = Math.round(tree.x * width);
    const foot = hill(clamp(x, 0, width - 1)) + Math.round(4 * tree.size * scale);

    Match.value(tree.kind).pipe(
      Match.when("pine", () => {
        const shape = Pine(Math.round(tree.x * 1000), 24 * tree.size * scale, 52 * tree.size * scale);
        plant(shape, x - Math.round(shape.width / 2), foot - shape.height - unit(2), needles);
        for (let y = foot - unit(2); y < foot; y++) for (let dx = -1; dx <= 1; dx++) plot(x + dx, y, bark, 0.4);
      }),
      Match.when("bare", () => {
        const shape = BareTree(Math.round(tree.x * 1000) + 5, 50 * tree.size * scale);
        plant(shape, x - Math.round(shape.width / 2), foot - shape.height, bark);
      }),
      Match.exhaustive,
    );
  }

  // A soft shadow holds each dog to the ground.
  for (const { shape, x: left, y: top } of dogs) {
    const { width: long, height: tall } = shape.body;
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = 0; dx < long; dx++) {
        const x = left + dx + 4;
        const y = top + tall - 2 + dy;
        const i = y * width + x;
        const fade = 1 - ((dx / long - 0.5) * 2) ** 2 - (dy / 4) ** 2;
        if (fade > 0 && x >= 0 && x < width && y < height && land[i] === snow) tones[i] = at(tones, i) - 0.55 * fade;
      }
    }
  }

  const clouds = Clouds({ width, height, horizon, scale, clearing, bands: DuskClouds, colors: palette.cloud });
  const flakes = Array.makeBy(Math.round((width * height) / 420), (i) => ({
    x: random(i, 51) * width,
    y: random(i, 52) * height,
    fall: 5 + random(i, 53) * 5,
    phase: random(i, 54) * 6,
    color: palette.flakes[Math.floor(random(i + 500, 4) * palette.flakes.length)] ?? 0,
  }));

  return (pixels: Uint32Array, seconds: number) => {
    const dot = (x: number, y: number, color: number) => {
      if (x >= 0 && x < width && y >= 0 && y < height) pixels[y * width + x] = color;
    };

    pixels.set(sky);

    clouds(pixels, seconds);

    for (let i = 0; i < size; i++) {
      const building = at(town, i);
      if (building !== 0) pixels[i] = building;
      else if (ridge[i] !== 0) pixels[i] = at(ridge, i);
    }

    const line = width + trolley.width + 420 * scale;
    const ahead = Math.round(((width * 0.2 + trolley.width + seconds * 13 * scale) % line) - trolley.width);
    stamp(pixels, width, height, trolley, ahead, track - trolley.height);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const what = at(land, i);
        const colors = ramps[what - 1];
        if (colors === undefined) continue;
        const stir = what === snow ? (wind(x, y, seconds) - 0.45) * 0.12 : 0;
        pixels[i] = shade(colors, at(tones, i) + stir, threshold(x, y));
      }
    }

    for (const { shape, coat, x: left, y: top } of dogs) {
      const parts = [[shape.far, palette[coat]], [shape.body, palette[coat]], [shape.collar, palette.collar]] as const;
      for (const [part, colors] of parts) {
        for (let y = 0; y < part.height; y++) {
          for (let x = 0; x < part.width; x++) {
            const tone = at(part.tones, y * part.width + x);
            if (tone !== EMPTY) dot(left + x, top + y, shade(colors, tone, threshold(left + x, top + y)));
          }
        }
      }
    }

    for (const { x: start, y: from, fall, phase, color } of flakes) {
      const y = Math.floor((from + seconds * fall) % height);
      const drift = start - seconds * 2 + Math.sin(seconds * 1.6 + phase) * 4;
      const x = Math.floor(((drift % width) + width) % width);
      if (at(clearing, y * width + x) > 0.35) dot(x, y, color);
    }

    // A few clumps of tall grass stand above the snow along the bottom edge, in front of the paws.
    for (let x = -4; x < width + 8; x++) {
      const vigor = random(x, 5);
      if (noise(x * 0.07, 7) <= 0.68 || vigor < 0.4) continue;
      const tall = Math.floor(2 + random(x, 9) * ground * 0.22);
      const gust = wind(x, height, seconds) + 0.25 * Math.sin(seconds * 2 + x * 0.4) * random(x, 3);
      for (let k = 0; k < tall; k++) {
        const up = k / tall;
        dot(x - Math.round(up * up * gust * 4), height - 1 - k, shade(palette.bark, 0.35 + up * 0.5, 0.5));
      }
    }
  };
};

/** A dog in the hero: its left edge, its height, and its coat color. */
type Dog = { readonly breed: Breed; readonly x: number; readonly height: number; readonly coat: Coat };

/** The seated doodle and approaching terrier that meet in the hero. */
const Greeting: { readonly width: number; readonly dogs: readonly Dog[] } = {
  width: 675,
  dogs: [
    { breed: "doodle", x: 0, height: 372, coat: "white" },
    { breed: "terrier", x: 324, height: 382, coat: "golden" },
  ],
};

type HeroOptions = Pick<ParkOptions, "width" | "height" | "words"> & {
  /** How many CSS pixels wide one canvas pixel is. */
  readonly pixel: number;
  /** The space the page leaves for the dogs. */
  readonly stage: Box;
};

/** Fits the dogs to the space the page leaves for them, and the park to the dogs. */
export const HeroPark = ({ width, height, pixel, words, stage }: HeroOptions, rasterize?: Rasterizer) => {
  const fit = stage.width / Greeting.width;

  return Park({
    width,
    height,
    ground: Math.round(clamp(stage.height * pixel * 0.346, 64, 140) / pixel),
    scale: (4 / pixel) * clamp((stage.height * pixel) / 359, 0.6, 1.2),
    words,
    dogs: Array.map(Greeting.dogs, ({ breed, x, height: size, coat }): PlacedDog => {
      const tall = Math.round(size * fit);

      return { shape: DogFigure(breed, tall, rasterize), coat, x: stage.x + Math.round(x * fit), y: stage.y + stage.height - tall };
    }),
  });
};
