import { Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Head, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { Schedule } from "../../../../features/locations/schedule.component.js";
import { User } from "../../../../lib/auth/schema.js";
import { PageHead, PendingPageHead } from "../../../../lib/layout/page-head.component.js";
import { LocationByIdQuery } from "../../../../lib/locations/by-id.query.js";
import { toPreview } from "../../../../lib/locations/preview.js";
import { Feedback } from "../../../../ui/Feedback.js";
import { Loading } from "../../../../ui/Loading.js";
import { MatchQueryState } from "../../../../ui/MatchQueryState.js";
import { focusSearch } from "../../../../ui/Search.js";
import { NotFound } from "./not-found.component.js";

const Message = UiSchema.TaggedEnum({ QueryChanged: { query: Schema.String }, QueryCleared: {} });

export const LocationPage = Html.component({
  name: "LocationPage",
  props: Schema.Struct({ location: AsyncResult.Schema(LocationByIdQuery), session: Schema.Option(User) }),
  model: Schema.Struct({ query: Schema.String }),
  message: Message,
}).make({
  init: () => ({ query: "" }),
  head: () => [Head.title("Park schedule")],
  update: {
    QueryChanged: ($, { query }) => $.evolve({ query }),
    QueryCleared: ($) => $.set({ query: "" }).run(focusSearch),
  },
  view: (h, { query }) => {
    const { location: result, session } = h.props;
    const page = h.main.class("page");

    return AsyncResult.builder(result)
      // Comes first, because MatchQueryState would keep showing a park that has since been removed.
      .onErrorTag("LocationNotFound", () => NotFound(h, {}))
      .orElse(() =>
        MatchQueryState(result, {
          onInitial: () => page.children(PendingPageHead(h), Loading(h, "Loading park…")),
          onFailure: () =>
            page.children(
              PageHead(h, { title: "Park unavailable" }),
              Feedback(h, "We couldn’t load the park. Please refresh the page."),
            ),
          onSuccess: (location) => {
            const { name, day, address, events } = toPreview(location);

            return page.children(
              PageHead(h, { title: name, meta: `${day} · ${address}` }),
              Schedule(h, {
                events,
                signedIn: Option.isSome(session),
                query,
                onQuery: (query) => Message.QueryChanged({ query }),
                onClear: Message.QueryCleared(),
              }),
            );
          },
        }),
      );
  },
});
