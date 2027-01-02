import { Effect, Schema } from "effect";
import { Command } from "effect/ui";

import { readPhoto } from "../../lib/guests/photo.js";

/** Reads the photo in a chosen file, or nothing when the browser can't open it. */
export const ReadPhoto = Command.make(
  "guests/ReadPhoto",
  { args: { file: Schema.instanceOf(File) }, mode: "switch" },
  ({ file }) => Effect.option(readPhoto(file)),
);
