import type { Html } from "effect/ui/html";

import { PageHead } from "./Page.js";

const date = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "long",
  month: "long",
  day: "numeric",
});

export const Greeting = <M>(h: Html.H<M>, name: string) =>
  PageHead(h, { title: `hey, ${name}`, meta: date.format() });
