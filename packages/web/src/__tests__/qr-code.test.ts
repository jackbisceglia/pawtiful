import { createCanvas, Path2D } from "@napi-rs/canvas";
import { Locations } from "@pawtiful/catalog/locations";
import { Array, Effect, Option, Schema } from "effect";
import { Html, HtmlServer } from "effect/ui/html";
import jsQR from "jsqr";
import { expect, it } from "vitest";

import { QrCode } from "../features/flyer/qr-code.component.js";
import { publicUrl, Routes } from "../routes/index.js";

const Code = Html.component({
  name: "Code",
  props: Schema.Struct({ url: Schema.String }),
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: {},
  view: (h) => QrCode(h, { url: h.props.url, label: "QR code" }),
});

const scan = (html: string) => {
  const [, side] = /viewBox="0 0 (\d+) \d+"/.exec(html) ?? [];
  const [, path] = / d="([^"]+)"/.exec(html) ?? [];
  const pixel = 8;
  const quietZone = 4;
  const size = (Number(side) + quietZone * 2) * pixel;

  const context = createCanvas(size, size).getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, size, size);
  context.scale(pixel, pixel);
  context.translate(quietZone, quietZone);
  context.fillStyle = "#000";
  context.fill(new Path2D(path));

  return jsQR(context.getImageData(0, 0, size, size).data, size, size)?.data;
};

it("draws a code that scans to the Location's public page", async () => {
  const { id } = Option.getOrThrow(Array.head(Locations));
  const url = publicUrl(Routes.Location.href({ params: { id } }));
  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(Code, { url }));

  expect(url).toBe("https://pawtiful.fyi/parks/71P7DywiePQt");
  expect(scan(html)).toBe(url);
});
