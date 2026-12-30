import { vi } from "vitest";

/** Stands in for the browser's image tools, which read any file as a 400 by 300 photo. */
export const stubImages = () => {
  const drawImage = vi.fn();

  vi.stubGlobal("createImageBitmap", () => Promise.resolve({ width: 400, height: 300, close: () => undefined }));
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext = () => ({ fillRect: () => undefined, drawImage });
      convertToBlob = ({ type }: { readonly type: string }) => Promise.resolve(new Blob(["small"], { type }));
    },
  );

  return drawImage;
};
