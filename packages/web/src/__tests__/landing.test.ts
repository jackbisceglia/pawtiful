import { Array, Effect } from "effect";
import { HtmlServer } from "effect/ui/html";
import { expect, it } from "vitest";

import { FooterSky } from "../pages/landing/art/footer.js";
import { Park } from "../pages/landing/art/hero.js";
import { LandingPage } from "../pages/landing/Page.js";

it("leads the main button to a section on the page", async () => {
  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(LandingPage, {}));
  const targets = Array.map([...html.matchAll(/href="\/#([^"]+)"/g)], ([, id]) => id);

  expect(targets).toHaveLength(1);
  for (const id of targets) expect(html).toContain(`id="${String(id)}"`);
});

it("shows the visit already joined before any motion starts", async () => {
  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(LandingPage, {}));

  expect(html).toContain('aria-label="Going, 6:00 pm"');
});

const width = 240;
const height = 160;
const words = { x: 20, y: 30, width: 110, height: 60 };

it.each([
  { scene: "hero", paint: Park({ width, height, ground: 34, scale: 1, words: [words], dogs: [] }) },
  { scene: "footer", paint: FooterSky({ width, height, scale: 1, words: [words] }) },
])("moves the $scene but never what is behind the words", ({ paint }) => {
  const at = (seconds: number) => {
    const pixels = new Uint32Array(width * height);
    paint(pixels, seconds);

    return pixels;
  };

  const behindWords = (pixels: Uint32Array) =>
    Array.makeBy(words.height, (y) => {
      const start = (words.y + y) * width + words.x;

      return pixels.slice(start, start + words.width);
    });

  const opening = at(0);
  expect(Array.flatMap(behindWords(opening), (row) => [...row])).not.toContain(0);

  // Ten minutes is long enough for every cloud, snowflake, leaf and bird to pass the words.
  for (let seconds = 5; seconds <= 600; seconds += 5) {
    const later = at(seconds);

    expect(later).not.toEqual(opening);
    expect(behindWords(later)).toEqual(behindWords(opening));
  }
});
