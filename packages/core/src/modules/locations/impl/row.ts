import { Effect, Option, Schema } from "effect";

import type { UserId } from "../../users/contract/schema.js";
import type { EventWithVisitsRow } from "../../visits/contract/sql.js";
import { LocationWithSchedule } from "../contract/schedule.js";
import {
  Location,
  LocationInsert,
  LocationWithViewer,
} from "../contract/schema.js";
import type { LocationRow } from "../contract/sql.js";

export const toInsert = Schema.encodeEffect(LocationInsert);

const toEncoded = (row: LocationRow) => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export const fromRow = (row: LocationRow) =>
  Schema.decodeEffect(Location)(toEncoded(row));

export const fromRowWithViewer = (
  { saved, ...row }: LocationRow & { readonly saved: boolean },
  viewerId: Option.Option<UserId>,
) =>
  Schema.decodeEffect(LocationWithViewer)({
    ...toEncoded(row),
    viewer: Option.match(viewerId, {
      onNone: () => null,
      onSome: (userId) => ({ userId, saved }),
    }),
  });

export const fromRowWithSchedule = (
  row: LocationRow & { readonly events: readonly EventWithVisitsRow[] },
) =>
  Schema.decodeEffect(LocationWithSchedule)({
    ...toEncoded(row),
    schedule: row.events.map((event) => ({
      ...event,
      startsAt: event.startsAt.toISOString(),
      createdAt: event.createdAt.toISOString(),
      updatedAt: event.updatedAt.toISOString(),
      visits: event.visits.map((visit) => ({
        visitId: visit.id,
        user: {
          id: visit.user.id,
          displayName: visit.user.name,
          photo: visit.user.image,
        },
        guests: visit.guests,
        createdAt: visit.createdAt.toISOString(),
      })),
    })),
  });

export const fromRows = (rows: readonly LocationRow[]) =>
  Effect.forEach(rows, fromRow);
