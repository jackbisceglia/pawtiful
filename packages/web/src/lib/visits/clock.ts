import { DateTime, Stream } from "effect";

/** The current minute, now and each time it changes. */
export const currentMinute = Stream.tick("5 seconds").pipe(
  Stream.mapEffect(() => DateTime.now),
  Stream.map(DateTime.startOf("minute")),
  Stream.changes,
);
