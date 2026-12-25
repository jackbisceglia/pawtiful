import { Effect, Schema } from "effect";
import type { View } from "effect/ui";
import { Html, HtmlServer } from "effect/ui/html";
import { expect, it } from "vitest";

import { AvatarRow, GuestAvatar } from "../lib/guests/avatar.component.js";
import { Avatar } from "../ui/Avatar.js";

const render = async (view: (h: Html.H<never>) => View.Content<never>) => {
  const Example = Html.component({
    name: "Example",
    model: Schema.Struct({}),
    message: Schema.Never,
  }).make({
    init: () => ({}),
    update: ($) => $.model,
    view,
  });

  const { html } = await Effect.runPromise(HtmlServer.renderToHtml(Example, {}));
  return html;
};

it("sizes a named image inside the avatar", async () => {
  const html = await render((h) => Avatar(h, { name: "Ada", src: "  /ada.jpg  ", size: "lg" }));

  expect(html).toContain('class="avatar avatar--lg"><img src="/ada.jpg" alt="Ada"');
});

it("labels initials with the full name for both Users and Guests", async () => {
  const name = "Zoë-Mae III";
  const initials = 'class="avatar avatar--md avatar--initials" role="img" aria-label="Zoë-Mae III">ZM</span>';

  expect(await render((h) => Avatar(h, { name }))).toContain(initials);
  expect(await render((h) => Avatar(h, { name, src: "" }))).toContain(initials);
  expect(await render((h) => Avatar(h, { name, src: "   " }))).toContain(initials);
  expect(await render((h) => GuestAvatar(h, { name }))).toContain(initials);
});

it("keeps the portrait label and includes overflow Guests in the row label", async () => {
  const html = await render((h) =>
    AvatarRow(h, {
      guests: [
        { id: "1", name: "Birdie", portrait: { coat: "golden", ears: "flop" }, entering: true },
        { id: "2", name: "Mochi" },
      ],
      max: 1,
      muted: true,
    }),
  );

  expect(html).toContain('aria-label="Birdie, Mochi"');
  expect(html).toContain('class="avatar avatar--md avatar--flat is-entering"><svg');
  expect(html).toContain('role="img" aria-label="Birdie"');
  expect(html).toContain('avatar--more avatar--flat" aria-hidden="true">+1</span>');
});
