import { Effect, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Html, HtmlServer } from "effect/ui/html";
import { expect, it } from "vitest";

import { UpcomingVisits } from "../features/visits/upcoming.component.js";

it("explains an empty Upcoming section without linking elsewhere", async () => {
  const Example = Html.component({
    name: "Example",
    model: Schema.Struct({}),
    message: Schema.Void,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) => h.div.children(UpcomingVisits(h, AsyncResult.success([]), AsyncResult.initial())),
  });

  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(Example, {}));

  expect(html).toContain("No visits coming up");
  expect(html).toContain("When you plan one, you’ll find its park, day and time here.");
  expect(html).toContain('aria-hidden="true"');
  expect(html).not.toMatch(/<(a|button)\b/);
});
