import { writeFile } from "node:fs/promises";

import { Greeting } from "./greeting.js";

const image = Greeting({
  width: 250,
  height: 222,
  park: { left: 330, ground: 26, scale: 0.9 },
  words: { x: 0, y: 0, width: 250, height: 98 },
  dogs: [
    { breed: "doodle", coat: "white", tall: 172, x: 16, y: 112 },
    { breed: "terrier", coat: "golden", tall: 176, x: 163, y: 107 },
  ],
  // Large enough that a printer keeps the art pixels square.
  pixel: 8,
});

await writeFile(new URL("../src/features/flyer/scene.png", import.meta.url), image.toBuffer("image/png"));
