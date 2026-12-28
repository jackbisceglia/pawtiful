import { PhotoUrl } from "@pawtiful/core/lib/schema";
import { Effect, Schema } from "effect";
import { Base64 } from "effect/encoding";

// Three times the largest avatar, for the sharpest phone screens.
const SIDE = 216;

export class PhotoUnreadable extends Schema.TaggedError<
  PhotoUnreadable,
  { readonly brand: unique symbol }
>()("PhotoUnreadable", { cause: Schema.Defect() }) {}

/** Crops an image file to a small square and encodes it for the API, which stores photos inline. */
export const readPhoto = Effect.fn("readPhoto")(
  function* (file: Blob) {
    const image = yield* Effect.acquireRelease(
      Effect.tryPromise(() => createImageBitmap(file)),
      (image) =>
        Effect.sync(() => {
          image.close();
        }),
    );
    const canvas = new OffscreenCanvas(SIDE, SIDE);
    const context = yield* Effect.fromNullishOr(canvas.getContext("2d"));
    const crop = Math.min(image.width, image.height);

    // JPEG has no transparency, and an empty canvas would turn it black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, SIDE, SIDE);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, (image.width - crop) / 2, (image.height - crop) / 2, crop, crop, 0, 0, SIDE, SIDE);

    const photo = yield* Effect.tryPromise(() => canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 }));
    const bytes = yield* Effect.tryPromise(() => photo.arrayBuffer());

    return PhotoUrl.make(`data:${photo.type};base64,${Base64.encode(new Uint8Array(bytes))}`);
  },
  Effect.scoped,
  Effect.mapError((cause) => new PhotoUnreadable({ cause })),
);
