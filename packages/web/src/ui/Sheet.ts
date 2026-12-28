import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { Dialog } from "effect/ui/kit";

export type SheetOptions<M> = {
  readonly key?: string | undefined;
  readonly open: boolean;
  readonly label: string;
  readonly onClose: M;
  readonly topLayer?: boolean | undefined;
};

/** A dialog that rises from the bottom on phones and sits in the middle of wider screens. */
export const Sheet = <M, R = never>(
  h: Html.H<M>,
  { key, open, label, onClose, topLayer }: SheetOptions<M>,
  ...children: readonly View.Input<M, R>[]
) =>
  Dialog(h, {
    key,
    props: { open, topLayer },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: () => onClose,
      Settled: () => undefined,
    },
    view: (dialog) =>
      h.div.style({ display: "contents" }).children(
        dialog.portal(h.div)?.children(
          dialog.backdrop(h.div.class("sheet-scrim")),
          dialog
            .popup(h.div.class("sheet"))
            .attr("aria-label", label)
            .children(...children),
        ),
      ),
  });
