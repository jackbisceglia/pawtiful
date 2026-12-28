import { Schema } from "effect";
import { Head } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";

import { PageHead } from "../../../../lib/layout/page-head.component.js";
import { buttonClass } from "../../../../ui/Button.js";
import { Routes } from "../../../index.js";

/** The park page for a Location that doesn't exist. */
export const NotFound = Html.component({
  name: "NotFound",
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: () => [
    Head.title("Page not found"),
    // The browser finds this out after a 200, so the status can't keep the page out of search results.
    HtmlHead.meta({ name: "robots", content: "noindex" }),
  ],
  view: (h) =>
    h.main.class("page").children(
      PageHead(h, { title: "Page not found", meta: "The link may be old or mistyped." }),
      h.div.children(
        h.a.class(buttonClass({ variant: "primary" })).attr("href", Routes.Home.href()).children("Back to home"),
      ),
    ),
});
