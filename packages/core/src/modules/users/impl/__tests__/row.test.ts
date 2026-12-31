import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Schema } from "effect";

import { User, UserId } from "../../contract/schema.js";
import type { UserRow } from "../../contract/sql.js";
import { fromRow } from "../row.js";

const id = UserId.make("00000000-0000-4000-8000-000000000001");

const row = (overrides: Partial<UserRow> = {}): UserRow => ({
  id,
  email: "ada@example.com",
  emailVerified: true,
  name: "Ada",
  image: "https://example.com/ada.png",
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
      expect(DateTime.formatIso(user.createdAt)).toBe(
        "2026-01-01T00:00:00.000Z",
      );
      expect(DateTime.formatIso(user.updatedAt)).toBe(
        "2026-01-02T00:00:00.000Z",
      );
    }),
  );

  it.effect("decodes a null photo", () =>
    Effect.gen(function* () {
      const user = yield* fromRow(row({ image: null }));
      expect(user.photo).toBeNull();
    }),
  );

  it.effect("rejects stored profiles that violate the email or photo rules", () =>
    Effect.gen(function* () {
      for (const fields of [
        { email: `${"a".repeat(243)}@example.com` },
        { image: "https://?" },
        { image: "data:image/png;base64,A" },
      ]) {
        yield* Effect.flip(fromRow(row(fields)));
      }
    }),
  );

  it.effect("rejects an invalid photo with a SchemaError", () =>
    Effect.gen(function* () {
      const error = yield* fromRow(
        row({ image: "http://example.com/ada.png" }),
      ).pipe(Effect.flip);

      expect(error).toMatchObject({ _tag: "SchemaError" });
    }),
  );
});
