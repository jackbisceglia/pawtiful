import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { WebUrlQuery } from "../../lib/config/web-url.query.js";
import { Flyer } from "./flyer.component.js";

/** A decorative miniature of a Location's flyer, as wide as its container. */
export const FlyerPreview = Html.component({
  name: "FlyerPreview",
  props: Schema.Struct({ location: Location }),
  queries: { webUrl: { query: WebUrlQuery, args: () => ({}) } },
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: ($) => $.model,
  view: (h) =>
    h.div.class("flyer-preview").attr("aria-hidden", "true").children(
      Option.match(AsyncResult.value(h.queries.webUrl), {
        onNone: () => null,
        onSome: (webUrl) => Flyer(h, { location: h.props.location, webUrl }),
      }),
    ),
}).pipe(Component.provide(WebUrlQuery.layer, { server: false }));
