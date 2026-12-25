import { Array, Option } from "effect";
import type { Html } from "effect/ui/html";

import { PageHead } from "../../../features/layout/page-head.component.js";
import { YourLocations } from "../../../features/locations/list.component.js";
import { UpcomingVisits } from "../../../features/visits/upcoming.component.js";
import type { User } from "../../../lib/auth/schema.js";
import { Locations } from "../../../lib/locations/preview.js";

const date = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "long",
  month: "long",
  day: "numeric",
});

const yours = Array.take(Locations, 2);

export const DashboardPage = <M>(h: Html.H<M>, session: Option.Option<User>) =>
  Option.match(session, {
    onNone: () => null,
    onSome: ({ name }) =>
      h.main.class("page dashboard").children(
        PageHead(h, { title: `hey, ${name}`, meta: date.format() }),
        UpcomingVisits(h, yours),
        YourLocations(h, yours),
      ),
  });
