import { Api } from "@pawtiful/core/modules/api/contract";
import { Location } from "@pawtiful/core/modules/locations/contract/schema";
import { VisitGuestIds } from "@pawtiful/core/modules/visits/contract/schema";
import { Array, DateTime, Effect, Option, Schema } from "effect";
import { HttpApiClientError } from "effect/http-api";
import { Query, UiHttpApi } from "effect/ui";

import { ApiClient } from "../api/service.js";
import { User } from "../auth/schema.js";
import { ViewerData } from "../auth/session.query.js";

export type UpcomingVisit = typeof UpcomingVisit.Type;
export const UpcomingVisit = Schema.Struct({
  location: Location,
  startsAt: Schema.DateTimeUtc,
  guestIds: VisitGuestIds,
});

// One Visit per User and park slot, even before the server assigns a Visit ID.
export const slotKey = ({ location, startsAt }: Pick<UpcomingVisit, "location" | "startsAt">) =>
  `${location.id}:${DateTime.formatIso(startsAt)}`;

export class UpcomingVisitsQuery extends Query.Service<UpcomingVisitsQuery>()("visits/Upcoming", {
  success: Schema.Array(UpcomingVisit),
  error: UiHttpApi.schemas({ api: Api, group: "visits", endpoint: "listUpcoming" }).error,
  // Partition the browser cache by User. Only the session cookie goes to the server.
  args: { userId: User.fields.id },
  tags: [ViewerData],
  staleTime: "1 minute",
  idleTimeToLive: "5 minutes",
  refetchInterval: "1 minute",
  persist: false,
}) {
  static readonly layer = this.toLayer(
    Effect.fn("Visits.upcoming")(function* () {
      const { visits } = yield* ApiClient;
      const upcoming = yield* HttpApiClientError.wrap(visits.listUpcoming());
      return Array.map(upcoming, ({ guestIds, event: { location, startsAt } }) => ({ guestIds, location, startsAt }));
    }),
  );
}

export const upcomingVisits = {
  query: UpcomingVisitsQuery,
  args: ({ props }: { readonly props: { readonly session: Option.Option<User> } }) =>
    Option.map(props.session, ({ id }) => ({ userId: id })).pipe(Option.getOrUndefined),
  dropPrevious: true,
  restore: false,
} as const;

export type UpcomingVisitsResult = Query.Result<typeof UpcomingVisitsQuery>;
