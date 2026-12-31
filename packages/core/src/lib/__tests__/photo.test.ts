import { expect, it } from "@effect/vitest";
import { Option, Schema } from "effect";

import { PhotoInput, PhotoUrl } from "../schema.js";

it.each(["https://?", "data:image/png;base64,A"])(
  "keeps %s readable without accepting new writes",
  (photo) => {
    expect(Schema.decodeSync(PhotoUrl)(photo)).toBe(photo);
    expect(Schema.decodeOption(PhotoInput)(photo)).toSatisfy(Option.isNone);
  },
);

it.each(["https://example.org/a%20b.jpg", "data:image/webp;base64,YQ=="])(
  "preserves %s through a write and read",
  (photo) => {
    const input = Schema.decodeSync(PhotoInput)(photo);
    expect(Schema.encodeSync(PhotoUrl)(input)).toBe(photo);
  },
);
