import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Sky } from "./sky.component.js";

type PageHeadOptions<M> = {
  readonly action?: View.Content<M> | null;
  readonly title: string;
  readonly meta?: string | undefined;
};

export const PendingPageHead = <M>(h: Html.H<M>) => h.div.class("page__head").children(Sky(h));

export const PageHead = <M>(h: Html.H<M>, { title, meta, action }: PageHeadOptions<M>) =>
  // The sky is composed around these words, so a new title needs a new sky.
  h.div.class("page__head").key(title).children(
    Sky(h),
    action === undefined
      ? h.h1.class("h1").children(title)
      : h.div.class("page__title").children(
          h.h1.class("h1").children(title),
          h.div.class("page__action").children(action),
        ),
    meta !== undefined && h.p.class("page__meta").children(meta),
  );
