import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";

import { Button } from "./Button.js";

export type SheetOptions<M> = {
  /** An element with this ID as its `data-final-focus` gets the focus when the sheet closes. */
  readonly id: string;
  readonly open: boolean;
  readonly title: string;
  readonly description?: string | undefined;
  /** Decoration that fills a band behind the title. It has to be dark, because the title turns white. */
  readonly banner?: View.Content<M> | undefined;
  readonly onClose: M;
};

/** A dialog that rises from the bottom on phones and sits in the middle of wider screens. */
export const Sheet = <M, R = never>(
  h: Html.H<M>,
  { id, open, title, description, banner, onClose }: SheetOptions<M>,
  ...children: readonly View.Input<M, R>[]
) =>
  Dialog(h, {
    key: id,
    props: { id, open },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => onClose,
      Settled: () => undefined,
    },
    view: (dialog) =>
      h.div.style({ display: "contents" }).children(
        dialog.portal(h.div)?.children(
          dialog.backdrop(h.div.class("sheet-scrim")),
          dialog.popup(h.div.class("sheet")).children(
            banner === undefined
              ? dialog.title(h.h2.class("sheet__title")).children(title)
              : h.div.class("sheet__banner").children(
                  banner,
                  dialog.title(h.h2.class("sheet__title")).children(title),
                ),
            description !== undefined && dialog.description(h.p.class("sheet__description")).children(description),
            ...children,
            Button(h, { variant: "ghost", icon: "x", ariaLabel: "Close", onPress: onClose }).class("sheet__close"),
          ),
        ),
      ),
  });
