/**
 * A pointer state pinned with a class (`.is-hover`, `.is-focus`,
 * `.is-active`), so /storybook can show it without a real pointer. The
 * component CSS styles each class exactly like the live state.
 */
export type Pin = "hover" | "focus" | "active";

export const pinClass = (pin: Pin | undefined) =>
  pin === undefined ? undefined : `is-${pin}`;
