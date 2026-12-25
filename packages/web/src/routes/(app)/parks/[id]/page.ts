import { Array, Option, Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { PageHead } from "../../../../features/layout/page-head.component.js";
import { Schedule } from "../../../../features/locations/schedule.component.js";
import { User } from "../../../../lib/auth/schema.js";
import { Locations } from "../../../../lib/locations/preview.js";

const Message = UiSchema.TaggedEnum({ QueryChanged: { query: Schema.String } });

export const LocationPage = Html.component({
  name: "LocationPage",
  props: Schema.Struct({ id: Schema.String, session: Schema.Option(User) }),
  model: Schema.Struct({ query: Schema.String }),
  message: Message,
}).make({
  init: () => ({ query: "" }),
  update: { QueryChanged: ($, { query }) => $.evolve({ query }) },
  view: (h, { query }) => {
    const { id, session } = h.props;
    const page = h.main.class("page");

    return Option.match(
      Array.findFirst(Locations, (location) => location.id === id),
      {
        onNone: () =>
          page.children(PageHead(h, { title: "Park not found", meta: "We couldn’t find a park with that link." })),
        onSome: ({ name, day, address, events }) =>
          page.children(
            PageHead(h, { title: name, meta: `${day} · ${address}` }),
            Schedule(h, {
              events,
              signedIn: Option.isSome(session),
              query,
              onQuery: (query) => Message.QueryChanged({ query }),
            }),
          ),
      },
    );
  },
});
