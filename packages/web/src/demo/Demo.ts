import "./demo.css";

import { floorToQuarterHour } from "@pawtiful/core/lib/schema";
import { DateTime, Equal, Schema, Stream } from "effect";
import { Command, Head, Router, Subscription } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";

import { AppRoute, DemoRoute } from "../routes.js";
import { Load, Save } from "./api.js";
import { Message, Model, Panel } from "./model.js";
import { localDay } from "./time.js";
import { slotRef } from "./timeline.js";
import { view } from "./pages.js";

const navigate = Router.navigable(AppRoute);
const clock = Subscription.make(
  "CurrentQuarter",
  Stream.tick("15 seconds").pipe(
    Stream.mapEffect(() => DateTime.now),
    Stream.map((now) => Message.Tick({ now: floorToQuarterHour(now) })),
  ),
);

export const Demo = Html.component({
  name: "Demo",
  props: Schema.Struct({ route: DemoRoute }),
  model: Model,
  message: Message,
}).make({
  init: ($) =>
    $.set({ page: null, panel: Panel.Closed(), pending: true, error: "" }).run(
      Load.make({
        ...$.props,
        day: "",
        focus:
          $.props.route._tag === "Location"
            ? ($.props.route.search.at ?? null)
            : null,
      }),
    ),
  subscriptions: () => [clock],
  head: ({ model, props }) => [
    Head.title(
      `${model.page?._tag === "Location" ? model.page.location.title : props.route._tag} · Pawtiful`,
    ),
  ],
  update: {
    PickLocation: ($, { id }) =>
      $.run(navigate.Location.push({ params: { id } }).pipe(Command.asNoop)),
    Tick: ($, { now }) => {
      const { page } = $.model;
      return !page || !("now" in page) || Equal.equals(page.now, now)
        ? $.model
        : $.evolve({ page: { ...page, now } });
    },
    Load: ($, { day }) =>
      $.model.pending
        ? $.model
        : $.evolve({ pending: true, error: "" }).run(
            Load.make({ ...$.props, day, focus: null }),
          ),
    Loaded: ($, { page, focus }) => {
      const next = $.evolve({ page, pending: false, error: "" });
      if (page._tag !== "Location") return next;
      const target =
        focus ??
        ($.model.page?._tag === "Location" && $.model.page.day === page.day
          ? undefined
          : page.day === localDay(page.now, page.location.timezone)
            ? page.now
            : (page.events[0]?.startsAt ??
              DateTime.toUtc(
                DateTime.makeZonedUnsafe(`${page.day}T09:00:00Z`, {
                  timeZone: page.location.timezone,
                  adjustForTimeZone: true,
                }),
              )));
      if (target === undefined) return next;
      const scrolled = next.run(
        HtmlCommand.ScrollIntoView.make({
          ref: slotRef(target),
          options: { block: "center" },
        }).pipe(Command.asNoop),
      );
      const { route } = $.props;
      if (!$.model.page || route._tag !== "Location") return scrolled;
      return scrolled.run(
        Router.patchSearch(AppRoute, route, {
          at: Equal.equals(target, page.now) ? undefined : target,
        }).pipe(Command.asNoop),
      );
    },
    Show: ($, { panel }) =>
      $.model.pending ? $.model : $.evolve({ panel, error: "" }),
    Submit: ($, { change }) =>
      $.model.pending
        ? $.model
        : $.evolve({ pending: true, error: "" }).run(Save.make({ change })),
    Saved: ($, { panel, focus }) => {
      const { page } = $.model;
      if (!page) return $.model;
      const day =
        page._tag !== "Location"
          ? ""
          : focus
            ? localDay(focus, page.location.timezone)
            : page.day;
      return $.evolve({
        panel:
          page._tag === "Profile" && panel._tag === "Guests"
            ? Panel.Closed()
            : panel,
      }).run(Load.make({ ...$.props, day, focus }));
    },
    Failed: ($, { error, expired }) => {
      const { page } = $.model;
      return expired && page && page._tag !== "Parks"
        ? $.evolve({
            pending: false,
            error,
            panel: Panel.Auth({ signup: false }),
            page: { ...page, user: null, guests: [] },
          })
        : $.evolve({ pending: false, error });
    },
  },
  view: (h, model) => view(h, model, h.props.route),
});
