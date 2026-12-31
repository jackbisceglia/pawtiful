import { expect, it } from "@effect/vitest";
import { Option, Schema } from "effect";

import { PhotoUrl } from "../schema.js";

it.each(["https://?", "data:image/png;base64,A"])(
  "rejects malformed photo %s",
  (photo) => {
    expect(Schema.decodeOption(PhotoUrl)(photo)).toSatisfy(Option.isNone);
  },
);

it.each(["https://example.org/a%20b.jpg", "data:image/webp;base64,YQ=="])(
  "preserves %s through a round trip",
  (photo) => {
    const input = Schema.decodeSync(PhotoUrl)(photo);
    expect(Schema.encodeSync(PhotoUrl)(input)).toBe(photo);
  },
);
