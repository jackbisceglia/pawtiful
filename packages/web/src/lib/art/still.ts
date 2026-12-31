type StillOptions = {
  readonly width: number;
  readonly height: number;
  readonly color: (x: number, y: number) => number;
};

/** Paints a canvas once, pixel by pixel. A color of 0 leaves the pixel clear. */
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
