import { Option } from "effect";
import type { Html } from "effect/ui/html";

export type Pin = "hover" | "focus" | "active";

/** Shows a component in a pointer state it can't hold on its own; put it in an `inert` container. */
export const pinned = <B extends { class(...tokens: readonly Html.ClassToken[]): B }>(
  builder: B,
  pin: Pin | undefined,
): B => builder.class(Option.match(Option.fromUndefinedOr(pin), { onNone: () => false, onSome: (pin) => `is-${pin}` }));
