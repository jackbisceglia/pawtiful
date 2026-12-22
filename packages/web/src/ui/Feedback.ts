import type { Html } from "effect/ui/html";

export const Feedback = <M>(h: Html.H<M>, message: string) =>
  h.p.class("p feedback").attr("role", "alert").children(message);
