import type { Html } from "effect/ui/html";

export const Paw = <M>(h: Html.H<M>) => h.span.class("paw").attr("aria-hidden", "true");
