import { Array, Effect, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Command, Component, Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Flyer } from "../../../../../features/flyer/flyer.component.js";
import { locationList, LocationListQuery } from "../../../../../lib/locations/list.query.js";
import { Button, buttonClass } from "../../../../../ui/Button.js";
import { Feedback } from "../../../../../ui/Feedback.js";
import { Icon } from "../../../../../ui/Icon.js";
import { Loading } from "../../../../../ui/Loading.js";
import { Routes } from "../../../../index.js";

const Message = UiSchema.TaggedEnum({ PrintClicked: {} });

const Print = Command.make("Print", {}, () =>
  Effect.sync(() => {
    window.print();
  }),
);

export const FlyerPage = Html.component({
  name: "FlyerPage",
  props: Schema.Struct({ id: Schema.String }),
  queries: { locations: locationList },
  model: Schema.Struct({}),
  message: Message,
}).make({
  init: () => ({}),
  // Browsers suggest the title as the file name when someone saves the flyer as a PDF.
  head: ({ props, queries }) => [
    Head.title(
      AsyncResult.value(queries.locations).pipe(
        Option.flatMap(Array.findFirst(({ id }) => id === props.id)),
        Option.match({ onNone: () => "Park flyer", onSome: ({ title }) => `${title} flyer` }),
      ),
    ),
  ],
  update: { PrintClicked: ($) => $.run(Print.make().pipe(Command.asNoop)) },
  view: (h) => {
    const { id } = h.props;
    const page = h.div.class("flyer-page");

    return AsyncResult.builder(h.queries.locations)
      .onSuccess((locations) =>
        Option.match(Array.findFirst(locations, (location) => location.id === id), {
          onNone: () => page.children(h.h1.class("h1").children("Park not found"), h.p.children("We couldn’t find a park with that link.")),
          onSome: (location) =>
            page.children(
              h.header.class("flyer-page__bar").children(
                h.a
                  .class(buttonClass({ variant: "ghost" }))
                  .attr("href", Routes.Location.href({ params: { id } }))
                  .children(Icon(h, "chevronLeft"), h.span.children("Back to park")),
                Button(h, { variant: "primary", icon: "printer", label: "Print flyer", onPress: Message.PrintClicked() }),
              ),
              h.p
                .class("flyer-page__help")
                .children("If nothing opens, print from your browser’s menu. Inside another app, open this page in your browser first."),
              h.main.children(Flyer(h, location)),
            ),
        }),
      )
      .onError(() => page.children(Feedback(h, "We couldn’t load the park. Please refresh the page.")))
      .orElse(() => page.children(Loading(h, "Loading flyer…")));
  },
}).pipe(Component.provide(LocationListQuery.layer, { server: false }));
