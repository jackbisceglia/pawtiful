import { LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Effect, Layer, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema, type View } from "effect/ui";
import { Html } from "effect/ui/html";

import { Flyer } from "../../../../../features/flyer/flyer.component.js";
import { WebUrlQuery } from "../../../../../lib/config/web-url.query.js";
import { LocationByIdQuery } from "../../../../../lib/locations/by-id.query.js";
import { Button, buttonClass } from "../../../../../ui/Button.js";
import { Feedback } from "../../../../../ui/Feedback.js";
import { Icon } from "../../../../../ui/Icon.js";
import { Loading } from "../../../../../ui/Loading.js";
import { MatchQueryState } from "../../../../../ui/MatchQueryState.js";
import { Routes } from "../../../../index.js";
import { NotFoundPage } from "../../../../not-found.js";

const Message = UiSchema.TaggedEnum({ PrintClicked: {} });

const Print = Command.make("Print", {}, () =>
  Effect.sync(() => {
    window.print();
  }),
);

export const FlyerPage = Html.component({
  name: "FlyerPage",
  props: Schema.Struct({ id: LocationId }),
  queries: {
    location: { query: LocationByIdQuery, restore: false, args: ({ props: { id } }) => ({ params: { locationId: id } }) },
    webUrl: { query: WebUrlQuery, args: () => ({}) },
  },
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  // Browsers suggest the title as the file name when someone saves the flyer as a PDF.
  head: ({ queries }) => [
    Head.title(
      Option.match(AsyncResult.value(queries.location), {
        onNone: () => "Park flyer",
        onSome: ({ title }) => `${title} flyer`,
      }),
    ),
  ],
  update: { PrintClicked: ($) => $.run(Print.make().pipe(Command.asNoop)) },
  view: (h) => {
    const { id } = h.props;
    const { location, webUrl } = h.queries;
    const page = h.div.class("flyer-page");

    const previewPage = (preview: View.Content<typeof Message.Type>, ready: boolean) =>
      page.children(
        h.header.class("flyer-page__bar").children(
          h.a
            .class(buttonClass({ variant: "ghost" }))
            .attr("href", Routes.Location.href({ params: { id } }))
            .children(Icon(h, "chevronLeft"), h.span.children("Back to park")),
          Button(h, { variant: "primary", icon: "printer", label: "Print flyer", disabled: !ready, onPress: Message.PrintClicked() }),
        ),
        h.p
          .class("flyer-page__help")
          .children("If nothing opens, print from your browser’s menu."),
        h.main.children(preview),
      );

    return AsyncResult.builder(location)
      // Comes first, because MatchQueryState would keep showing a park that has since been removed.
      .onErrorTag("LocationNotFound", () => NotFoundPage(h, {}))
      .orElse(() =>
        MatchQueryState(AsyncResult.all({ location, webUrl }), {
          onInitial: () => previewPage(h.div.class("flyer").children(Loading(h, "Loading flyer…")), false),
          onFailure: () => previewPage(Feedback(h, "We couldn’t load the park. Please refresh the page."), false),
          onSuccess: (flyer) => previewPage(Flyer(h, flyer), true),
        }),
      );
  },
}).pipe(Component.provide(Layer.merge(LocationByIdQuery.layer, WebUrlQuery.layer), { server: false }));
