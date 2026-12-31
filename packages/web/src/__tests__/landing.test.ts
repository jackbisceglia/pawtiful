import { Array, Effect, Layer, Option, String as Str } from "effect";
import { Router } from "effect/ui";
import { HtmlServer } from "effect/ui/html";
import { expect, it } from "vitest";

import { App } from "../App.js";
import { DisabledApiClientLayer } from "../lib/api/layer.js";
import { Auth } from "../lib/auth/service.js";
import { DuskSky } from "../lib/art/dusk.js";
import { FooterSky } from "../routes/(marketing)/landing/art/footer.js";
import { Park } from "../routes/(marketing)/landing/art/hero.js";
import { Routes } from "../routes/index.js";

const renderLanding = () =>
  HtmlServer.renderToHtml(App, Router.props(Routes)).pipe(
    Effect.provide([Router.static({ routes: Routes, url: "/" }), Layer.mock(Auth, {}), DisabledApiClientLayer]),
    Effect.runPromise,
  );

it("links the logo home and the main button to a section on the page", async () => {
  const { html } = await renderLanding();
  const logo = Option.getOrUndefined(Option.flatMap(Str.match(html, /<a\b[^>]*aria-label="Pawtiful"[^>]*>/), Array.head));
  const targets = Array.map(Array.fromIterable(Str.matchAll(html, /href="\/#([^"]+)"/g)), ([, id]) => id);

  expect(logo).toContain(`href="${Routes.Home.href()}"`);
  expect(targets).toHaveLength(1);
  for (const id of targets) expect(html).toContain(`id="${String(id)}"`);
});

it("shows the visit already joined before any motion starts", async () => {
  const { html } = await renderLanding();

  expect(html).toContain('aria-label="Going, 6:00 pm"');
});

const width = 240;
const height = 160;
const words = { x: 20, y: 30, width: 110, height: 60 };

it.each([
  { scene: "hero", paint: Park({ width, height, ground: 34, scale: 1, words: [words], dogs: [] }) },
  { scene: "dusk sky", paint: DuskSky({ width, height, scale: 1, words: [words], night: 90 }) },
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

it("fades the dusk sky to nothing by its last row", () => {
  const pixels = new Uint32Array(width * height);
  DuskSky({ width, height, scale: 1, words: [words], night: 90 })(pixels, 0);

  expect(pixels.slice(0, (words.y + words.height) * width)).not.toContain(0);
  expect(new Set(pixels.slice(-width))).toEqual(new Set([0]));
});
