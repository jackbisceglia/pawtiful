import type { Html } from "effect/ui/html";

import { Sky } from "./sky.component.js";

type PageHeadOptions = {
  readonly title: string;
  readonly meta?: string | undefined;
};

export const PendingPageHead = <M>(h: Html.H<M>) => h.div.class("page__head").children(Sky(h));

export const PageHead = <M>(h: Html.H<M>, { title, meta }: PageHeadOptions) =>
  // The sky is composed around these words, so a new title needs a new sky.
  h.div.class("page__head").key(title).children(
    Sky(h),
    h.h1.class("h1").children(title),
    meta !== undefined && h.p.class("page__meta").children(meta),
  );
