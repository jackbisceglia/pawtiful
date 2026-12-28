import { Schema } from "effect";
import { Head } from "effect/ui";
import { Html, HtmlHead } from "effect/ui/html";

import { buttonClass } from "../ui/Button.js";
import { Lockup } from "../ui/Mark.js";
import { Paw } from "../ui/Paw.js";
import { Routes } from "./index.js";

/** The page for a URL that matches no route. */
export const NotFoundPage = Html.component({
  name: "NotFoundPage",
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: () => [
    Head.title("Page not found"),
    // A missing park's flyer shows this after a 200, so the status can't keep it out of search results.
    HtmlHead.meta({ name: "robots", content: "noindex" }),
  ],
  view: (h) => {
    const home = h.a.attr("href", Routes.Home.href());

    return h.div.class("not-found").children(
      h.header.class("not-found__header").children(
        home.class("not-found__home").attr("aria-label", "Pawtiful").children(Lockup(h)),
      ),
      h.main.class("not-found__main").children(
        Paw(h),
        h.h1.class("h1 not-found__title").children("Page not found"),
        h.p.class("not-found__detail").children("The link may be old or mistyped."),
        home.class("not-found__action", buttonClass({ variant: "primary", size: "lg" })).children("Back to home"),
      ),
    );
  },
});
