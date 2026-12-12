import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Schema } from "effect";

import {
  DisplayName,
  EmailAddress,
  User,
  UserId,
} from "../../contract/schema.js";
import { usersTable } from "../../contract/sql.js";
import { fromRow, toInsert } from "../row.js";

type UserRow = typeof usersTable.$inferSelect;

const id = UserId.make("00000000-0000-4000-8000-000000000001");

const row = (overrides: Partial<UserRow> = {}): UserRow => ({
  id,
  email: "ada@example.com",
  emailVerified: true,
  name: "Ada",
  image: "https://example.com/ada.png",
  archivedAt: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-02T00:00:00.000Z"),
  ...overrides,
});

describe("users row codec", () => {
  it.effect("decodes a row into a validated User", () =>
    Effect.gen(function* () {
      const user = yield* fromRow(row());

      expect(Schema.is(User)(user)).toBe(true);
      expect(user.displayName).toBe("Ada");
      expect(user.photo).toBe("https://example.com/ada.png");
      expect(user.archivedAt).toBeNull();
      expect(DateTime.toDateUtc(user.createdAt).toISOString()).toBe(
        "2026-01-01T00:00:00.000Z",
      );
      expect(DateTime.toDateUtc(user.updatedAt).toISOString()).toBe(
        "2026-01-02T00:00:00.000Z",
      );
    }),
  );

  it.effect("decodes nullable photo and archivedAt", () =>
    Effect.gen(function* () {
      const user = yield* fromRow(
        row({
          image: null,
          archivedAt: new Date("2026-01-03T00:00:00.000Z"),
        }),
      );

      expect(user.photo).toBeNull();
      expect(
        user.archivedAt === null
          ? null
          : DateTime.toDateUtc(user.archivedAt).toISOString(),
      ).toBe("2026-01-03T00:00:00.000Z");
    }),
  );

  it.effect("rejects an invalid photo with a SchemaError", () =>
    Effect.gen(function* () {
      const error = yield* fromRow(
        row({ image: "http://example.com/ada.png" }),
      ).pipe(Effect.flip);

      expect(error).toBeInstanceOf(Schema.SchemaError);
    }),
  );

  it.effect("encodes a minimal insert without optional columns", () =>
    Effect.gen(function* () {
      const encoded = yield* toInsert({
        id,
        email: EmailAddress.make("ada@example.com"),
        displayName: DisplayName.make("Ada"),
      });

      expect(encoded).toEqual({
        id,
        email: "ada@example.com",
        name: "Ada",
      });
      expect("emailVerified" in encoded).toBe(false);
      expect("image" in encoded).toBe(false);
    }),
  );

  it.effect("encodes optional columns and a null photo", () =>
    Effect.gen(function* () {
      const encoded = yield* toInsert({
        id,
        email: EmailAddress.make("ada@example.com"),
        displayName: DisplayName.make("Ada"),
        emailVerified: false,
        photo: null,
      });

      expect(encoded).toEqual({
        id,
        email: "ada@example.com",
        name: "Ada",
        emailVerified: false,
        image: null,
      });
    }),
  );
});
