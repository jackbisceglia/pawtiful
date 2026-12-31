import { GlobalFonts } from "@napi-rs/canvas";
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

import { Greeting } from "./greeting.js";

const image = Greeting({
  width: 240,
  height: 126,
  park: { left: 190, ground: 13, scale: 0.75 },
  words: { x: 14, y: 13, width: 50, height: 12 },
  // The noses meet far enough right to leave most of the card to the landscape.
  dogs: [
    { breed: "doodle", coat: "white", tall: 118, x: 91, y: 64 },
    { breed: "terrier", coat: "golden", tall: 121, x: 195, y: 61 },
  ],
  pixel: 5,
});

const context = image.getContext("2d");
const font = createRequire(import.meta.url).resolve(
  "@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2",
);
if (!GlobalFonts.registerFromPath(font, "Bricolage")) throw new Error("Missing Bricolage Grotesque");
context.fillStyle = "#FAFAF9";
context.font = "800 64px Bricolage";
context.letterSpacing = "-1.92px";
context.fillText("pawtiful", 72, 116);
await writeFile(new URL("../public/og.png", import.meta.url), image.toBuffer("image/png"));
