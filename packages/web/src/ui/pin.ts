/** Storybook can pin pointer states using the same styles as live controls. */
export type Pin = "hover" | "focus" | "active";

export const pinClass = (pin: Pin | undefined) =>
  pin === undefined ? undefined : `is-${pin}`;
