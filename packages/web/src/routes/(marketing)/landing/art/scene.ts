import { Array, Match } from "effect";

import type { Box } from "../../../../lib/art/sky.js";
import type { Rasterizer } from "./dogs.js";
import { FooterSky } from "./footer.js";
import { HeroPark } from "./hero.js";

// The build and the browser must use the same composition, even between breakpoints.
const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
export const layouts = [
  [0, 390, 589, 92, box(20, 106, 350, 224), box(35, 386, 320, 181)],
  [460, 540, 668, 92, box(27, 106, 359, 232), box(48, 394, 445, 252)],
  [640, 768, 708, 92, box(38, 106, 419, 244), box(206, 406, 494, 280)],
  [900, 960, 620, 92, box(48, 144, 460, 229), box(380, 322, 480, 272)],
  [1060, 1152, 620, 92, box(58, 144, 506, 240), box(482, 282, 551, 312)],
  [1260, 1440, 620, 92, box(120, 144, 539, 246), box(611, 233, 637, 361)],
  [1540, 1600, 660, 99, box(160, 155, 576, 256), box(684, 249, 680, 385)],
  [1800, 1920, 740, 112, box(240, 176, 656, 275), box(829, 281, 765, 433)],
  // Above 1920px the content stays centered at a fixed size. Extend the scenery on either side.
  [1921, 2560, 740, 112, box(560, 176, 656, 275), box(1149, 281, 765, 433)],
  [2561, 3840, 740, 112, box(1200, 176, 656, 275), box(1789, 281, 765, 433)],
] as const;

type Layout = (typeof layouts)[number];

export const scene = ([, width, height, footer, text, dogs]: Layout, section: "hero" | "footer", rasterize?: Rasterizer) => {
  const logo = box(text.x, 26, 117, 28);
  const link = box(width - text.x - 60, 30, 60, 20);

  return Match.value(section).pipe(
    Match.when("hero", () => compose(width, height, [logo, link, text], dogs, rasterize)),
    Match.when("footer", () =>
      compose(width, footer, [box(text.x, footer / 2 - 14, 117, 28), box(link.x, footer / 2 - 11, 60, 22)]),
    ),
    Match.exhaustive,
  );
};

/** Convert the layout in CSS pixels to the pixel grid shared by the still and the live canvas. */
const compose = (cssWidth: number, cssHeight: number, words: readonly Box[], stage?: Box, rasterize?: Rasterizer) => {
  const pixel = cssWidth < 600 ? 2 : cssWidth < 1800 ? 3 : 4;
  const width = Math.ceil(cssWidth / pixel);
  const height = Math.ceil(cssHeight / pixel);

  const place = (box: Box) => ({
    x: Math.round(box.x / pixel),
    y: Math.round(box.y / pixel),
    width: Math.round(box.width / pixel),
    height: Math.round(box.height / pixel),
  });

  const layout = { width, height, words: Array.map(words, place) };
  const draw = stage
    ? HeroPark({ ...layout, pixel, stage: place(stage) }, rasterize)
    : FooterSky({ ...layout, scale: Math.min(width / 600, height / 85) });

  return { width, height, draw };
};
