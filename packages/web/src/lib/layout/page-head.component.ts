import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Sky } from "./sky.component.js";

type PageHeadOptions<M> = {
  readonly title: string;
  readonly meta?: string | undefined;
  readonly action?: View.Input<M> | undefined;
};

export const PageHead = <M>(h: Html.H<M>, { title, meta, action }: PageHeadOptions<M>) =>
  // The sky is composed around these words, so a new title needs a new sky.
  h.div.class("page__head").key(title).children(
    Sky(h),
    h.h1.class("h1").children(title),
    meta !== undefined && h.p.class("page__meta").children(meta),
    action !== undefined && h.div.class("page__action").children(action),
  );
