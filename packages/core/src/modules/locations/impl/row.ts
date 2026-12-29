import { Effect, Schema } from "effect";

import type { EventWithVisitsRow } from "../../visits/contract/sql.js";
import { LocationWithSchedule } from "../contract/schedule.js";
import {
  Location,
  LocationInsert,
  LocationSummary,
} from "../contract/schema.js";
import type { LocationRow } from "../contract/sql.js";

export const toInsert = Schema.encodeEffect(LocationInsert);

const toEncoded = <Row extends LocationRow>(row: Row) => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export const fromRow = (row: LocationRow) =>
  Schema.decodeEffect(Location)(toEncoded(row));

export const fromSummaryRow = (
  row: LocationRow & Pick<typeof LocationSummary.Encoded, "saved" | "viewerId">,
) => Schema.decodeEffect(LocationSummary)(toEncoded(row));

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
