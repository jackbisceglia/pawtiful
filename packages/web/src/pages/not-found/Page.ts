import type { Html } from "effect/ui/html";

export const NotFoundPage = <M>(h: Html.H<M>) =>
  h.main.children(h.h1.children("Not found"));
