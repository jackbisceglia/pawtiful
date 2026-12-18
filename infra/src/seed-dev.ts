import {
  guestsTable,
  usersTable,
} from "@pawtiful/core/lib/database/definitions/schema";
import { Database } from "@pawtiful/core/lib/database/service";
import { IdLayer } from "@pawtiful/core/lib/id/service";
import { floorToQuarterHour } from "@pawtiful/core/lib/schema";
import { EventsLayer } from "@pawtiful/core/modules/events/impl/layer";
import { GuestId } from "@pawtiful/core/modules/guests/contract/schema";
import {
  LocationId,
  LocationTitle,
} from "@pawtiful/core/modules/locations/contract/schema";
import { Locations } from "@pawtiful/core/modules/locations/contract/service";
import { LocationsLayer } from "@pawtiful/core/modules/locations/impl/layer";
import {
  GRIGGS_PARK,
  seedLocations,
} from "@pawtiful/core/modules/locations/impl/seed";
import { UserId } from "@pawtiful/core/modules/users/contract/schema";
import { Visits } from "@pawtiful/core/modules/visits/contract/service";
import { VisitsLayer } from "@pawtiful/core/modules/visits/impl/layer";
import { Action } from "alchemy";
import { DateTime, Effect, Layer } from "effect";
import { SecureRandom } from "effect/crypto";

import { LocalPostgres, Planetscale } from "./database.js";

const larkspur = LocationId.make("larkspur-dev");
const griggs = GRIGGS_PARK.id;
const neighbors = [
  ["Maya", "Birdie", "1552053831-71594a27632d", [0, 60]],
  ["Jonah", "Mochi", "1587300003388-59208cc962cb", [15, 1440]],
  ["Priya", "Biscuit", "1537151608828-ea2b11777ee8", [15, 45]],
] as const;

export const seedDev = Effect.gen(function* () {
  const database = yield* Database;
  const locations = yield* Locations;
  const visits = yield* Visits;

  yield* seedLocations;
  yield* locations.upsert({
    ...GRIGGS_PARK,
    id: larkspur,
    title: LocationTitle.make("Larkspur Commons"),
  });

  const now = floorToQuarterHour(yield* DateTime.now);
  for (const [i, [name, guest, image, minutes]] of neighbors.entries()) {
    const userId = UserId.make(
      `de000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    const guestId = GuestId.make(
      `de000000-0000-4000-8001-${String(i).padStart(12, "0")}`,
    );
    yield* database
      .insert(usersTable)
      .values({
        id: userId,
        name,
        email: `demo-${String(i)}@example.invalid`,
      })
      .onConflictDoNothing({ target: usersTable.id });
    yield* database
      .insert(guestsTable)
      .values({
        id: guestId,
        userId,
        name: guest,
        photo: `https://images.unsplash.com/photo-${image}?w=160&h=160&fit=crop`,
      })
      .onConflictDoNothing({ target: guestsTable.id });

    const schedule = (locationId: LocationId, offset: number) =>
      visits
        .schedule(userId, {
          locationId,
          startsAt: DateTime.add(now, { minutes: offset }),
          guestIds: [guestId],
        })
        .pipe(
          Effect.catchTag(
            ["VisitAlreadyExists", "VisitAlreadyPassed"],
            () => Effect.void,
          ),
        );

    for (const offset of minutes) yield* schedule(griggs, offset);
    if (i === 0) yield* schedule(larkspur, 30);
  }
}).pipe(
  Effect.provide(
    Layer.merge(LocationsLayer, VisitsLayer).pipe(
      Layer.provide(EventsLayer),
      Layer.provide(IdLayer),
      Layer.provide(SecureRandom.layerWebCrypto),
    ),
  ),
);

export const SeedDev = Action(
  "SeedDev",
  Effect.gen(function* () {
    const local = yield* LocalPostgres;
    const layer = Database.layer(
      local
        ? Effect.succeed(local.url)
        : yield* (yield* Planetscale).role.connectionUrl,
    );
    return (_input: { quarter: string }) => seedDev.pipe(Effect.provide(layer));
  }),
);
