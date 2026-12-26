import { Effect } from "effect";

const FRAMES_PER_SECOND = 12;

export type Scene = {
  readonly width: number;
  readonly height: number;
  readonly draw: (pixels: Uint32Array, seconds: number) => void;
};

/** Plays a canvas scene and replans it on resize. Return undefined from `plan` to keep the current scene. */
export const animate = Effect.fnUntraced(function* (canvas: HTMLCanvasElement, plan: () => Scene | undefined) {
  const context = canvas.getContext("2d");
  if (context === null) return;

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let paint: ((seconds: number) => void) | undefined;
  let frame = 0;
  let seconds = 0;
  let last = 0;
  let visible = false;

  const compose = () => {
    const scene = plan();
    if (scene === undefined) return;

    const { width, height, draw } = scene;
    canvas.width = width;
    canvas.height = height;

    const image = context.createImageData(width, height);
    const pixels = new Uint32Array(image.data.buffer);

    paint = (seconds) => {
      draw(pixels, seconds);
      context.putImageData(image, 0, 0);
    };
    paint(seconds);
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (now - last < 1000 / FRAMES_PER_SECOND) return;

    // Cap the step so the clouds don't jump after the tab was in the background.
    seconds += Math.min(0.2, (now - last) / 1000);
    last = now;
    paint?.(seconds);
  };

  const play = () => {
    cancelAnimationFrame(frame);
    if (visible && !still.matches) frame = requestAnimationFrame(tick);
  };

  const sightings = new IntersectionObserver((entries) => {
    visible = entries.at(-1)?.isIntersecting === true;
    play();
  });

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      compose();

      window.addEventListener("resize", compose);
      sightings.observe(canvas);
      still.addEventListener("change", play);
    }),
    () =>
      Effect.sync(() => {
        window.removeEventListener("resize", compose);
        sightings.disconnect();
        still.removeEventListener("change", play);
        cancelAnimationFrame(frame);
      }),
  );
});
