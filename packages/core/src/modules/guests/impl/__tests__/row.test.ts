import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Option, Schema } from "effect";

import { PhotoUrl } from "../../../../lib/schema.js";
import { UserId } from "../../../users/contract/schema.js";
import { GuestId, GuestInsert, GuestName } from "../../contract/schema.js";
import { guestsTable } from "../../contract/sql.js";
import { fromRow, toInsert } from "../row.js";

const guestId = GuestId.make("00000000-0000-4000-8000-0000000000a1");
const userId = UserId.make("00000000-0000-4000-8000-0000000000b1");
const photo = PhotoUrl.make("https://example.com/rex.png");

const row: typeof guestsTable.$inferSelect = {
  id: guestId,
  userId,
  name: "Rex",
  photo,
  archivedAt: new Date("2026-12-09T12:00:00.000Z"),
  createdAt: new Date("2026-12-01T10:00:00.000Z"),
  updatedAt: new Date("2026-12-02T11:00:00.000Z"),
};

const epochMillis = (dateTime: DateTime.Utc | null) =>
  DateTime.toEpochMillis(Option.getOrThrow(Option.fromNullishOr(dateTime)));

describe("guest row codec", () => {
  it.effect("decodes a row into the domain Guest", () =>
    Effect.gen(function* () {
      const guest = yield* fromRow(row);

      expect(guest.id).toBe(guestId);
      expect(guest.userId).toBe(userId);
      expect(guest.name).toBe("Rex");
      expect(guest.photo).toBe(photo);
      expect(guest.archivedAt).not.toBeNull();
      expect(epochMillis(guest.archivedAt)).toBe(
        Date.parse("2026-12-09T12:00:00.000Z"),
      );
      expect(epochMillis(guest.createdAt)).toBe(
        Date.parse("2026-12-01T10:00:00.000Z"),
      );
      expect(epochMillis(guest.updatedAt)).toBe(
        Date.parse("2026-12-02T11:00:00.000Z"),
      );
    }),
  );

  it.effect("keeps a null archivedAt as null", () =>
    Effect.gen(function* () {
      const guest = yield* fromRow({ ...row, archivedAt: null });

      expect(guest.archivedAt).toBeNull();
    }),
  );

  it.effect("rejects an invalid photo with a SchemaError", () =>
    Effect.gen(function* () {
      const error = yield* fromRow({ ...row, photo: "not-a-photo" }).pipe(
        Effect.flip,
      );

      expect(Schema.isSchemaError(error)).toBe(true);
    }),
  );

  it.effect("encodes a GuestInsert into table values", () =>
    Effect.gen(function* () {
      const insert = yield* toInsert(
        GuestInsert.make({
          id: guestId,
          userId,
          name: GuestName.make("Rex"),
          photo,
        }),
      );

      expect(insert).toEqual({ id: guestId, userId, name: "Rex", photo });
    }),
  );
});
