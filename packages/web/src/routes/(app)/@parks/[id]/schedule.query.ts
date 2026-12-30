import { type Location, LocationId } from "@pawtiful/core/modules/locations/contract/schema";
import { Array, DateTime, Effect, Layer, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { Query } from "effect/ui";

import { Session } from "../../../../lib/auth/session.query.js";
import { LocationListQuery } from "../../../../lib/locations/list.query.js";
import { SavedLocationsQuery } from "../../../../lib/locations/saved.query.js";
import { Day, dayOf } from "../../../../lib/visits/day.js";
import { scheduleArgs, ScheduleQuery } from "../../../../lib/visits/schedule.query.js";

const cachedLocation = Effect.fnUntraced(function* (id: LocationId) {
  const find = (items: readonly Location[]) => Array.findFirst(items, (item) => item.id === id);
  const list = AsyncResult.value(yield* LocationListQuery.peek({}));
  const location = Option.flatMap(list, find);
  if (Option.isSome(location)) return location;

  const session = Option.flatten(AsyncResult.value(yield* Session.peek({})));
  if (Option.isNone(session)) return Option.none<Location>();
  const saved = AsyncResult.value(yield* SavedLocationsQuery.peek({ userId: session.value.id }));
  return Option.flatMap(saved, find);
});

// Router.prefetch walks the initial page, before the Location lookup or clock can supply a day.
export class SchedulePrefetch extends Query.Service<SchedulePrefetch>()("locations/SchedulePrefetch", {
  args: { id: LocationId, day: Schema.UndefinedOr(Day) },
  success: Schema.Void,
  // Recompute the local day on intent. ScheduleQuery owns freshness and deduplication.
  staleTime: 0,
  persist: false,
  server: false,
}) {
  static readonly layer = this.toLayer(
    Effect.fn("SchedulePrefetch")(function* ({ id, day }) {
      const location = yield* cachedLocation(id);
      if (Option.isNone(location)) return;

      const date = day ?? dayOf(yield* DateTime.now, location.value.timezone);
      yield* ScheduleQuery.prefetch(scheduleArgs(location.value, date));
    }),
  ).pipe(Layer.provide(ScheduleQuery.layer));
}
