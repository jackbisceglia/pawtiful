type StillOptions = {
  readonly width: number;
  readonly height: number;
  /** The packed color of one pixel, or 0 to leave it clear. */
  readonly color: (x: number, y: number) => number;
};

/** Paints a canvas once, for art that doesn't move or change with its size. */
export const paintStill = (canvas: HTMLCanvasElement, { width, height, color }: StillOptions) => {
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");
  if (context === null) return;

  const image = context.createImageData(width, height);
  new Uint32Array(image.data.buffer).set(
    Uint32Array.from({ length: width * height }, (_, i) => color(i % width, Math.floor(i / width))),
  );
  context.putImageData(image, 0, 0);
};
