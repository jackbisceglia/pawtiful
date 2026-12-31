import { Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";
import { Router } from "effect/ui";
import { HtmlServer } from "effect/ui/html";
import { layerHttp } from "effect/ui/html/HtmlServerHttp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "../App.js";
import { DisabledApiClientLayer } from "../lib/api/layer.js";
import { Auth } from "../lib/auth/service.js";
import { Routes } from "../routes/index.js";

beforeEach(() => {
  vi.stubEnv("VITE_API_URL_BASE", undefined);
  vi.stubEnv("VITE_API_URL_PORT", undefined);
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const render = (url: string) =>
  HtmlServer.renderToHtml(App, Router.props(Routes), { static: url === "/" }).pipe(
    Effect.provide([Router.static({ routes: Routes, url }), Layer.mock(Auth, {}), DisabledApiClientLayer]),
    Effect.runPromise,
  );

it("prerenders the landing page and its hydration state", async () => {
  const page = await render("/");

  expect(page.failures).toHaveLength(0);
  expect(page.state["~static"]).toBe(true);
  expect(page.html).toContain('href="/auth/sign-in"');
  expect(page.html).toContain("Sign in");
  expect(page.html).toContain("The dog park is better");
  expect(page.html).toContain("Find your park");
  expect(page.html).toContain("Plan your visit");
  expect(page.html.match(/<canvas\b/g)).toHaveLength(2);
});

it.each(["/dashboard", "/profile"])("renders a splash before checking the session on %s", async (url) => {
  const page = await render(url);

  expect(page.failures).toHaveLength(0);
  expect(fetch).not.toHaveBeenCalled();
  expect(page.state["~deferred"]).toEqual([]);
  expect(page.html).toContain('class="session-splash"');
  expect(page.html).toContain("Checking your session");
  expect(page.html).toContain('class="session-loading"');
  expect(page.html).not.toContain('class="account__header"');
  expect(page.html).not.toContain('class="lockup"');
  expect(page.html).not.toContain("<form");
  expect(page.html).not.toContain('aria-label="Profile menu"');
  expect(page.html).not.toContain("Sign out");
  expect(page.state["~query"]).toEqual({});
});

it.each([
  ["/parks", "Loading parks…"],
  ["/parks/griggs-park1", "Loading park…"],
])("renders the public layout on %s without assuming a session", async (url, label) => {
  const page = await render(url);

  expect(page.failures).toHaveLength(0);
  expect(fetch).not.toHaveBeenCalled();
  expect(page.html).toContain('class="account__header"');
  expect(page.html).toContain('class="page__head"');
  expect(page.html).toContain('href="/parks"');
  expect(page.html).toContain(label);
  expect(page.html).not.toContain("Checking your session");
  expect(page.html).not.toContain('href="/auth/sign-in"');
  expect(page.html).not.toContain('href="/dashboard"');
  expect(page.html).not.toContain(">Park</h1>");
});

it("renders the selected park day, arrows and half hours in the first HTML without fetching", async () => {
  const page = await render("/parks/71P7DywiePQt?day=2027-01-02");

  expect(page.failures).toHaveLength(0);
  expect(fetch).not.toHaveBeenCalled();
  expect(page.html).toContain("Jan 2");
  expect(page.html).toContain('href="/parks/71P7DywiePQt?day=2027-01-01"');
  expect(page.html).toContain('href="/parks/71P7DywiePQt?day=2027-01-03"');
  expect(page.html).toContain('aria-label="Previous day"');
  expect(page.html).toContain('aria-label="Next day"');
  expect(page.html).toContain('class="day-bar__label"');
  expect(page.html.match(/class="slot__time"/g)).toHaveLength(48);
  expect(page.html).toContain("7:00 am");
  expect(page.html).toContain("11:30 pm");
});

it("includes both occurrences of the repeated hour before the Location loads", async () => {
  const page = await render("/parks/71P7DywiePQt?day=2026-11-01");

  expect(page.failures).toHaveLength(0);
  expect(fetch).not.toHaveBeenCalled();
  expect(page.html.match(/class="slot__time"/g)).toHaveLength(50);
  expect(page.html.match(/data-slot="90"/g)).toHaveLength(2);
});

it("renders park search before the browser loads the parks", async () => {
  const page = await render("/parks");

  expect(fetch).not.toHaveBeenCalled();
  expect(page.html).toContain('id="parks-search"');
  expect(page.html).toContain('aria-label="Search parks"');
  expect(page.html).not.toContain('class="parks__count"');
  expect(page.html).not.toContain("There are no parks yet.");
});

it.each(["/auth/sign-in", "/auth/sign-up"])("renders the form over the landing page on %s", async (url) => {
  const page = await render(url);

  expect(page.failures).toHaveLength(0);
  expect(page.head).toContain("<title data-eui>Pawtiful</title>");
  expect(page.html).toContain('class="landing"');
  expect(page.html).toContain('role="dialog"');
  expect(page.html).toContain("<form");
  expect(page.html).not.toContain("Checking your session");
  expect(page.state["~query"]).toEqual({});
});

it("leaves a flyer’s Location for the browser to load", async () => {
  const page = await render("/parks/griggs-park1/flyer");

  expect(page.failures).toHaveLength(0);
  expect(fetch).not.toHaveBeenCalled();
  expect(page.html).toContain("Loading flyer…");
});

it.each(["/nope", "/auth/nope", "/parks/nope", "/parks/nope/flyer"])("renders the 404 page on %s", async (url) => {
  const page = await render(url);

  expect(page.failures).toHaveLength(0);
  expect(page.head).toContain("Page not found, Pawtiful");
  expect(page.head).toContain("noindex");
  expect(page.html).toContain(">Page not found</h1>");
  expect(page.html).toContain('href="/"');
  expect(page.html).not.toContain("Checking your session");
});

it.each([
  ["/nope", 404],
  ["/parks/nope", 404],
  ["/parks/griggs-park1", 200],
])("answers %s with %i", async (path, status) => {
  const PagesLayer = layerHttp(App, { routes: Routes, document: ({ html }) => html }).pipe(
    Layer.provide([Layer.mock(Auth, {}), DisabledApiClientLayer]),
  );
  const { dispose, handler } = HttpRouter.toWebHandler(PagesLayer, { disableLogger: true });
  const response = await handler(new Request(`http://localhost${path}`));
  await dispose();

  expect(response.status).toBe(status);
});
