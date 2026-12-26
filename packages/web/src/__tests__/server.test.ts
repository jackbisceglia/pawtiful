import { Effect } from "effect";
import { Router } from "effect/ui";
import { HtmlServer } from "effect/ui/html";
import { expect, it } from "vitest";

import { App } from "../App.js";
import { Routes } from "../routes/index.js";

const render = (url: string) =>
  HtmlServer.renderToHtml(App, Router.props(Routes), { static: url === "/" }).pipe(
    Effect.provide(Router.static({ routes: Routes, url })),
    Effect.runPromise,
  );

it("prerenders the landing page and its hydration state", async () => {
  const page = await render("/");

  expect(page.failures).toHaveLength(0);
  expect(page.state["~static"]).toBe(true);
  expect(page.html).toContain("The dog park is better");
  expect(page.html).toContain("Find your park");
  expect(page.html).toContain("Plan your visit");
  expect(page.html.match(/<canvas\b/g)).toHaveLength(2);
});
