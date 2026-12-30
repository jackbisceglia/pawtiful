import { writeFile } from "node:fs/promises";

import { createCanvas } from "@napi-rs/canvas";

const palette: Record<string, string> = {
  b: "#819FDF",
  d: "#4668B7",
  l: "#B9CDF6",
  w: "#DBE7FF",
  k: "#233C76",
  r: "#F47D69",
  s: "#E4EBFA",
};

type Pose = readonly [
  back: number,
  head: number,
  ear: number,
  tail: number,
  hindX: number,
  hindY: number,
  foreX: number,
  foreY: number,
];

// Move grounded feet back four pixels per frame to match the forward motion.
const stride = [
  [10, 6, 0, 0, 11, 16, 14, 14],
  [9, 4, 1, 1, 7, 16, 17, 13],
  [7, 2, 2, 2, 3, 14, 21, 9],
  [5, 0, 2, 2, 2, 11, 23, 8],
  [4, 0, 1, 1, 2, 9, 24, 8],
  [4, 1, 0, 0, 3, 9, 24, 10],
  [5, 3, -1, -1, 6, 11, 22, 13],
  [8, 5, -1, -1, 9, 13, 19, 16],
  [9, 7, -1, -1, 12, 14, 15, 16],
  [10, 7, 0, 0, 14, 15, 11, 16],
] as const satisfies readonly Pose[];

const ballHeights = [0, 3, 5, 7, 8, 8, 7, 6, 4, 2];

const leap = [
  [10, 6, 0, 0, 11, 16, 14, 14],
  [9, 3, 1, 1, 7, 16, 17, 12],
  [4, -2, 2, 2, 3, 12, 21, 7],
  [0, -5, 2, 2, 2, 7, 23, 4],
  [-2, -7, 2, 1, 2, 3, 22, 3],
  [-3, -7, 1, 0, 4, 2, 20, 2],
  [-2, -5, 0, -1, 6, 3, 21, 4],
  [0, -2, -1, -1, 8, 5, 22, 8],
  [3, 1, -2, -1, 10, 9, 23, 12],
  [7, 5, -2, -1, 12, 13, 19, 16],
  [10, 8, -1, 0, 13, 15, 15, 16],
  [10, 7, 0, 0, 14, 15, 11, 16],
] as const satisfies readonly Pose[];

// A quicker recovery stride keeps the landing in time with the run.
const recovery = [stride[0], stride[1], stride[2], stride[4], stride[6], stride[7], stride[8], stride[9]];
const frames = [...stride, ...leap, ...recovery];
const frameWidth = 48;
const headroom = 12;
const height = 18 + headroom;
const strip = createCanvas(frameWidth * frames.length, height);
const context = strip.getContext("2d");

const stamp = (x: number, y: number, ...rows: string[]) => {
  for (const [dy, row] of rows.entries()) {
    for (let dx = 0; dx < row.length; dx++) {
      const color = palette[row.charAt(dx)];
      if (color === undefined) continue;
      context.fillStyle = color;
      context.fillRect(x + dx, y + dy, 1, 1);
    }
  }
};

const leg = (x: number, y: number, footX: number, footY: number, color: "b" | "d") => {
  const steps = Math.max(1, Math.abs(footX - x), Math.abs(footY - y));
  for (let i = 0; i <= steps; i++) {
    const left = Math.round(x + ((footX - x) * i) / steps);
    const top = Math.round(y + ((footY - y) * i) / steps);
    stamp(left, top, color + color, color + color);
  }
  stamp(footX + 2, footY + 1, color);
};

context.translate(0, headroom);
for (const [frame, pose] of frames.entries()) {
  const [back, head, ear, tail, hindX, hindY, foreX, foreY] = pose;
  const bounce = ballHeights[frame % ballHeights.length] ?? 0;
  stamp(9, 17, back < 7 ? "sssssss" : "sssssssssss");
  stamp(40, 17, "ssss");
  stamp(40, 13 - bounce, ".rr.", "rwrr", "rrrr", ".rr.");

  leg(10, back + 3, hindX + 3, hindY, "d");
  leg(15, back + 3, foreX - 3, foreY + (foreY < 15 ? 2 : -1), "d");
  stamp(3, back - 3 + tail, "ww", "wb", ".bb", "..bb", "...bb", "....bb");
  stamp(7, back, "..llllllllbb", ".llblblbbbbbb", "bbbbbbbbbbbbb", "bbbbbbbbbbbbb", "bbbbbbbbbbbb", ".bbbb...bbb");
  leg(8, back + 3, hindX, hindY, "b");
  leg(17, back + 3, foreX, foreY, "b");

  stamp(
    16,
    head,
    "..lllll",
    ".lllllll",
    "blblbbkb",
    "bbbbbbkb.kk",
    "bbbbbwwwwkk",
    "bbbbwwwwww",
    "bbbbwww.rr",
    "rrrrrr..r",
    ".bbbb",
  );
  stamp(12, head + 1 + ear, "...dddd", ".dddddd", "dddddd", ".ddd");
  context.translate(frameWidth, 0);
}

await writeFile(new URL("../src/features/visits/running-dog.png", import.meta.url), strip.toBuffer("image/png"));
