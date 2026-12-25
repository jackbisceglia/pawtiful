import { Effect, Schema } from "effect";
import { Html, HtmlServer } from "effect/ui/html";
import { expect, it } from "vitest";

import { Schedule } from "../features/locations/schedule.component.js";

it("shows a park without Events as empty instead of as a failed search", async () => {
  const Example = Html.component({
    name: "Example",
    model: Schema.Struct({}),
    message: Schema.Void,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view: (h) =>
      h.div.children(
        Schedule(h, { events: [], signedIn: true, query: "", onQuery: () => undefined, onClear: undefined }),
      ),
  });

  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(Example, {}));

  expect(html).toContain("No visits planned yet.");
  expect(html).not.toContain("<input");
  expect(html).not.toContain("Clear search");
});
