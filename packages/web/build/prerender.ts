import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { createCanvas, Path2D } from "@napi-rs/canvas";
import type { Plugin } from "vite";

import type { Rasterizer } from "../src/routes/(marketing)/landing/art/dogs.js";
import { layouts, scene } from "../src/routes/(marketing)/landing/art/scene.js";

export const rasterize: Rasterizer = (width, height) => {
  const context = createCanvas(width, height).getContext("2d");

  return (path, scaleX, scaleY) => {
    context.resetTransform();
    context.clearRect(0, 0, width, height);
    context.scale(scaleX, scaleY);
    context.fill(new Path2D(path));

    return context.getImageData(0, 0, width, height).data;
  };
};

const firstFrame = ({ width, height, draw }: ReturnType<typeof scene>) => {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  const image = context.createImageData(width, height);

  draw(new Uint32Array(image.data.buffer), 0);
  context.putImageData(image, 0, 0);

  // Lossless WebP keeps every pixel identical to the first live frame.
  return canvas.toBuffer("image/webp", 100);
};

/** Draws the landing page's art as still images, so it shows before JavaScript loads. */
export const prerender = (): Plugin => ({
  name: "pawtiful:prerender",
  configResolved({ root }) {
    const directory = join(root, "generated", "landing");
    mkdirSync(directory, { recursive: true });

    const rules = layouts.map((layout, index) => {
      const width = String(layout[1]);

      const frame = (section: "hero" | "footer") => {
        const art = scene(layout, section, rasterize);
        const file = `${section}-${width}.webp`;

        writeFileSync(join(directory, file), firstFrame(art));

        return `.landing .${section} .backdrop {
          --aspect: ${String(art.width / art.height)};
          --frame: url("./${file}?no-inline");
        }`;
      };

      return `@media (min-width: ${String(layout[0])}px) {
        .landing .backdrop { --scene-index: ${String(index)}; }
        ${frame("hero")}
        ${frame("footer")}
      }`;
    });

    writeFileSync(join(directory, "frames.css"), rules.join("\n"));
  },
});
