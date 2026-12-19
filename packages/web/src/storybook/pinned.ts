/**
 * Storybook only: shows a live component in a pointer state it can't hold on
 * its own. Components return builders, so this adds the pin class to the
 * element a component hands back; the component itself knows nothing about
 * it. The component CSS styles `.is-hover` / `.is-focus` / `.is-active`
 * exactly like the live state. Pinned specimens belong in an `inert`
 * container (StateMatrix cells are), so they aren't dead tab stops.
 */
import type { Html } from "effect/ui/html";

export type Pin = "hover" | "focus" | "active";

export const pinned = <B extends { class(...tokens: readonly Html.ClassToken[]): B }>(
  builder: B,
  pin: Pin | undefined,
): B => builder.class(pin !== undefined && `is-${pin}`);
